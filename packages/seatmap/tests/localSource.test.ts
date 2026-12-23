import { describe, expect, it } from 'vitest';
import stored from '../layouts/grand-oasis.json';
import { venue } from '../src/config/venue';
import { BasketStore } from '../src/data/basketStore';
import { LocalBookingRepository } from '../src/data/bookingRepository';
import { SeatSession } from '../src/data/seatSession';
import { computeSold, SEAT_MINE, SEAT_SOLD } from '../src/domain/layout';
import { rebuildLayout, type StadiumLayout } from '../src/domain/layoutExport';
import { LocalSeatSource, localCategories } from '../src/standalone/localSource';

const layout = rebuildLayout(stored as unknown as StadiumLayout);
const sold = computeSold(layout, venue.soldSeed);
const free = [...sold.keys()].filter((i) => sold[i] !== SEAT_SOLD);

function memory(): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  } as Storage;
}

function open(storage: Storage) {
  const source = new LocalSeatSource(venue, layout, sold, new BasketStore(storage), new LocalBookingRepository(storage));
  const session = new SeatSession(layout.seatCount, source, { limit: venue.maxSeatsPerOrder, limitCountsBooked: false, pollMs: 0 });
  return { source, session };
}

describe('the picker on its own page', () => {
  it('keeps the basket over a reload, without a deadline', async () => {
    const storage = memory();
    const first = open(storage);
    await first.session.open();
    await first.session.setHold(free.slice(0, 2));
    const second = open(storage);
    await second.session.open();
    expect(second.session.view.basket).toEqual(free.slice(0, 2));
    expect(second.session.view.hold?.expiresAt).toBeNull();
  });

  it('refuses sold seats and leaves the basket alone', async () => {
    const { session } = open(memory());
    await session.open();
    await session.setHold([free[0]]);
    const taken = sold.indexOf(SEAT_SOLD);
    await expect(session.setHold([free[0], taken])).rejects.toMatchObject({ seats: [taken] });
    expect(session.view.basket).toEqual([free[0]]);
  });

  it('turns the basket into booked seats that leave room for more', async () => {
    const { source, session } = open(memory());
    await session.open();
    await session.setHold(free.slice(0, 6));
    expect(session.view.room).toBe(0);
    await source.book();
    await session.refresh();
    expect(session.view.basket).toEqual([]);
    expect(session.view.status[free[0]]).toBe(SEAT_MINE);
    expect(session.view.room).toBe(6);
    await source.reset();
    await session.refresh();
    expect(session.view.status[free[0]]).not.toBe(SEAT_MINE);
  });

  it('adds up what the seats show', async () => {
    const { source, session } = open(memory());
    await session.open();
    await session.setHold(free.slice(0, 3));
    const { hold } = session.view;
    const totals = new Map(localCategories(venue).map((c) => [c.id, c.totalMinor]));
    const sum = free.slice(0, 3).reduce((n, seat) => n + totals.get(layout.blocks[layout.seatBlock[seat]].category)!, 0);
    expect(hold?.pricing.totalMinor).toBe(sum);
    expect(hold?.pricing.totalMinor).toBe(hold!.seats.reduce((n, seat) => n + seat.totalMinor, 0));
    expect(source.sum(free.slice(0, 3))).toEqual(hold?.pricing);
  });
});
