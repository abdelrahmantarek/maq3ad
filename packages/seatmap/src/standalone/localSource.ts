import type { Venue } from '../config/venue';
import type { BasketStore } from '../data/basketStore';
import type { Booking, BookingRepository } from '../data/bookingRepository';
import type { SeatCategory } from '../ui/picker';
import { HoldRefused, type SeatHold, type SeatSnapshot, type SeatSource } from '../data/seatSession';
import { encodeSeats } from '../domain/bitset';
import { findSeatIndex, seatId, SEAT_SOLD, type Layout } from '../domain/layout';
import { basketTotals, seatFee, seatTotal } from '../domain/pricing';

export function localCategories(venue: Venue): SeatCategory[] {
  return venue.categories.map(({ id, name, color, price }) => ({
    id,
    name,
    color,
    priceMinor: price * 100,
    feeMinor: seatFee(price, venue.serviceFeeRate) * 100,
    totalMinor: seatTotal(price, venue.serviceFeeRate) * 100,
  }));
}

/**
 * Stands in for the server on the picker's own page: the basket and the
 * bookings are kept in the visitor's browser, and nothing is on a deadline.
 */
export class LocalSeatSource implements SeatSource {
  private revision = 1;
  private loading: Promise<void> | null = null;
  private basket: number[] = [];
  private booked: number[] = [];
  private readonly venue: Venue;
  private readonly layout: Layout;
  private readonly sold: Uint8Array;
  private readonly store: BasketStore;
  private readonly bookings: BookingRepository;

  constructor(
    venue: Venue,
    layout: Layout,
    sold: Uint8Array,
    store: BasketStore,
    bookings: BookingRepository,
  ) {
    this.venue = venue;
    this.layout = layout;
    this.sold = sold;
    this.store = store;
    this.bookings = bookings;
  }

  async seats(has: number | null): Promise<SeatSnapshot | null> {
    this.loading ??= this.load();
    await this.loading;
    if (has === this.revision) return null;
    return {
      revision: this.revision,
      taken: encodeSeats((i) => this.sold[i] === SEAT_SOLD, this.layout.seatCount),
      mine: { held: [...this.basket], holdExpiresAt: null, booked: [...this.booked] },
    };
  }

  async currentHold(): Promise<SeatHold | null> {
    return this.priced(this.basket);
  }

  async hold(seats: number[]): Promise<SeatHold | null> {
    const clash = seats.filter((seat) => !this.open(seat));
    if (clash.length > 0) throw new HoldRefused('', clash);
    this.setBasket(seats);
    return this.priced(seats);
  }

  /** Turns the basket into a booking. */
  async book(): Promise<Booking> {
    const seats = [...this.basket];
    const booking = await this.bookings.book(seats.map((seat) => seatId(this.layout, seat)));
    this.booked.push(...seats);
    this.setBasket([]);
    return booking;
  }

  list(): Promise<Booking[]> {
    return this.bookings.list();
  }

  async reset(): Promise<void> {
    await this.bookings.reset();
    this.booked = [];
    this.revision++;
  }

  sum(seats: readonly number[]): { subtotalMinor: number; feesMinor: number; totalMinor: number } {
    const items = seats.map((seat) => ({ price: this.categoryOf(seat).price }));
    const { subtotal, fees, total } = basketTotals(items, this.venue.serviceFeeRate);
    return { subtotalMinor: subtotal * 100, feesMinor: fees * 100, totalMinor: total * 100 };
  }

  private async load(): Promise<void> {
    const indexes = (ids: string[]) => ids.map((id) => findSeatIndex(this.layout, id)).filter((i) => i >= 0);
    this.booked = (await this.bookings.list()).flatMap((booking) => indexes(booking.seatIds));
    this.basket = indexes(this.store.load())
      .filter((seat) => this.open(seat))
      .slice(0, this.venue.maxSeatsPerOrder);
  }

  private open(seat: number): boolean {
    return this.sold[seat] !== SEAT_SOLD && !this.booked.includes(seat);
  }

  private setBasket(seats: number[]): void {
    this.basket = [...seats];
    this.revision++;
    this.store.save(seats.map((seat) => seatId(this.layout, seat)));
  }

  private categoryOf(seat: number): Venue['categories'][number] {
    const { category } = this.layout.blocks[this.layout.seatBlock[seat]];
    const found = this.venue.categories.find((c) => c.id === category);
    if (!found) throw new Error(`Unknown category ${category}`);
    return found;
  }

  private priced(seats: readonly number[]): SeatHold | null {
    if (seats.length === 0) return null;
    return {
      seats: seats.map((seat) => {
        const { subtotalMinor, feesMinor, totalMinor } = this.sum([seat]);
        return { seat, priceMinor: subtotalMinor, feeMinor: feesMinor, totalMinor };
      }),
      expiresAt: null,
      pricing: this.sum(seats),
    };
  }
}
