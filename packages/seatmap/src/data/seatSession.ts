import { decodeSeats } from '../domain/bitset';
import { SEAT_FREE, SEAT_MINE, SEAT_SOLD } from '../domain/layout';

/** Availability of every seat of a match, as the server sends it. */
export interface SeatSnapshot {
  revision: number;
  /** See `decodeSeats`: 1 = cannot be had (sold, held by someone else, not on sale). */
  taken: string;
  mine: { held: number[]; holdExpiresAt: string | null; booked: number[] };
}

export interface HeldSeat {
  seat: number;
  priceMinor: number;
  feeMinor: number;
  totalMinor: number;
}

/** The visitor's basket: seats kept for them until `expiresAt`, with the server's prices. */
export interface SeatHold {
  seats: HeldSeat[];
  /** Null when the seats are not on a deadline (the picker's own demo page). */
  expiresAt: string | null;
  pricing: { subtotalMinor: number; feesMinor: number; totalMinor: number };
}

/** Where seats come from. The picker never talks to a server itself. */
export interface SeatSource {
  /** Current availability, or null when it is still at the revision the caller `has`. */
  seats(has: number | null, signal: AbortSignal): Promise<SeatSnapshot | null>;
  /** The basket as it stands, or null when there is none. */
  currentHold(signal: AbortSignal): Promise<SeatHold | null>;
  /**
   * Makes the basket exactly these seats, all or nothing; an empty list lets go
   * of all of them. Rejects with `HoldRefused` when the server says no.
   */
  hold(seats: number[]): Promise<SeatHold | null>;
}

/** The basket stays as it was. `seats` are the ones somebody else has, if that is why. */
export class HoldRefused extends Error {
  readonly seats: number[];

  constructor(message: string, seats: number[] = []) {
    super(message);
    this.name = 'HoldRefused';
    this.seats = seats;
  }
}

/** What a screen draws. A new object after every change, so it can be compared by identity. */
export interface SeatView {
  /** SEAT_FREE, SEAT_SOLD or SEAT_MINE per seat. Seats in the basket count as free. */
  status: Uint8Array;
  hold: SeatHold | null;
  basket: readonly number[];
  /** Seats of this match the visitor has booked already. */
  booked: number;
  /** How many more seats the visitor may take. */
  room: number;
  /** A change of the basket is on its way to the server. */
  busy: boolean;
}

export type SeatEvent =
  /** Seats that were sold, or became free again, since the last event. */
  | { type: 'seats'; changed: number[] }
  /** The basket, or whether it is being changed. */
  | { type: 'hold' }
  /** The deadline passed and these seats were let go. */
  | { type: 'expired'; seats: number[] };

export interface SeatSessionOptions {
  /** Most seats one visitor may have. */
  limit: number;
  /** Whether seats booked earlier count towards the limit. */
  limitCountsBooked?: boolean;
  /** Milliseconds between looks at availability; 0 never looks again by itself. */
  pollMs?: number;
  /** The server's clock, in milliseconds. */
  now?: () => number;
}

/** Longest delay setTimeout can take. */
const MAX_DELAY = 2 ** 31 - 1;
/** Lets the server get to the deadline first, so that it agrees the seats are gone. */
const GRACE = 500;

const sameSeats = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((seat) => b.includes(seat));

/**
 * Keeps one match's seats and the visitor's basket in step with the server.
 * Shared by every way of choosing seats, so that they always agree.
 */
export class SeatSession {
  readonly seatCount: number;
  private readonly source: SeatSource;
  private readonly options: SeatSessionOptions;
  private readonly status: Uint8Array;
  private readonly listeners = new Set<(event: SeatEvent) => void>();
  private readonly pollMs: number;
  private readonly now: () => number;
  private hold: SeatHold | null = null;
  private bookedSeats: number[] = [];
  private busy = false;
  /** The last availability that was taken in completely. */
  private revision: number | null = null;
  private opening: Promise<void> | null = null;
  private closed = false;
  private current: SeatView;
  private request: AbortController | null = null;
  private pollTimer: ReturnType<typeof setTimeout> | undefined;
  private expiryTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(seatCount: number, source: SeatSource, options: SeatSessionOptions) {
    this.seatCount = seatCount;
    this.source = source;
    this.options = options;
    this.status = new Uint8Array(seatCount);
    this.pollMs = options.pollMs ?? 8000;
    this.now = options.now ?? Date.now;
    this.current = this.draw();
  }

  /** Whether the limit is per customer and match, rather than per order. */
  get perCustomer(): boolean {
    return this.options.limitCountsBooked !== false;
  }

  get view(): SeatView {
    return this.current;
  }

  /** Bound, so that it can be handed over as it is. */
  readonly subscribe = (listener: (event: SeatEvent) => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Loads the seats and starts following them. Can be called again after a failure. */
  open(): Promise<void> {
    this.opening ??= this.load().catch((error: unknown) => {
      this.opening = null;
      throw error;
    });
    return this.opening;
  }

  close(): void {
    this.closed = true;
    this.request?.abort();
    clearTimeout(this.pollTimer);
    clearTimeout(this.expiryTimer);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisibility);
    this.listeners.clear();
  }

  /** Replaces the basket. Rejects with whatever the source rejected with. */
  async setHold(seats: readonly number[]): Promise<void> {
    if (this.busy || this.closed) return;
    // An answer already on its way may be older than what is about to change.
    this.request?.abort();
    clearTimeout(this.pollTimer);
    this.busy = true;
    this.emit({ type: 'hold' });
    try {
      this.hold = await this.source.hold([...seats]);
      this.watchDeadline();
    } catch (error) {
      if (error instanceof HoldRefused) this.markTaken(error.seats);
      throw error;
    } finally {
      this.busy = false;
      this.emit({ type: 'hold' });
      void this.refresh();
    }
  }

  /** Looks at availability now instead of at the next turn. */
  async refresh(): Promise<void> {
    if (this.closed || this.busy) return;
    clearTimeout(this.pollTimer);
    this.request?.abort();
    const request = new AbortController();
    this.request = request;
    try {
      const snapshot = await this.source.seats(this.revision, request.signal);
      if (request.signal.aborted) return;
      if (snapshot) await this.follow(snapshot, request.signal);
    } catch {
      // Offline or interrupted: what is on screen stays, and the next look may succeed.
    } finally {
      if (this.request === request) this.request = null;
      if (!request.signal.aborted) this.schedule();
    }
  }

  private async load(): Promise<void> {
    const request = new AbortController();
    this.request = request;
    const snapshot = await this.source.seats(this.revision, request.signal);
    if (snapshot) this.apply(snapshot);
    if (snapshot && snapshot.mine.held.length > 0) {
      this.hold = await this.source.currentHold(request.signal);
      this.watchDeadline();
    }
    if (this.closed) return;
    this.revision = snapshot?.revision ?? null;
    this.request = null;
    this.emit({ type: 'hold' });
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.onVisibility);
    this.schedule();
  }

  /** Takes in newer availability, and the basket too if it changed in another tab. */
  private async follow(snapshot: SeatSnapshot, signal: AbortSignal): Promise<void> {
    const before = this.basket();
    const changed = this.apply(snapshot);
    if (changed.length > 0) this.emit({ type: 'seats', changed });
    if (!sameSeats(before, snapshot.mine.held)) {
      const hold = snapshot.mine.held.length > 0 ? await this.source.currentHold(signal) : null;
      if (signal.aborted) return;
      const over = this.hold?.expiresAt && Date.parse(this.hold.expiresAt) <= this.now();
      this.hold = hold;
      this.watchDeadline();
      this.emit(over && !hold ? { type: 'expired', seats: before } : { type: 'hold' });
    }
    this.revision = snapshot.revision;
  }

  private apply(snapshot: SeatSnapshot): number[] {
    const next = decodeSeats(snapshot.taken, this.seatCount);
    for (let i = 0; i < next.length; i++) next[i] = next[i] ? SEAT_SOLD : SEAT_FREE;
    for (const seat of snapshot.mine.held) next[seat] = SEAT_FREE;
    for (const seat of snapshot.mine.booked) next[seat] = SEAT_MINE;
    this.bookedSeats = snapshot.mine.booked;
    const changed: number[] = [];
    for (let i = 0; i < next.length; i++) if (next[i] !== this.status[i]) changed.push(i);
    this.status.set(next);
    return changed;
  }

  private markTaken(seats: readonly number[]): void {
    const changed = seats.filter((seat) => this.status[seat] === SEAT_FREE);
    for (const seat of changed) this.status[seat] = SEAT_SOLD;
    if (changed.length > 0) this.emit({ type: 'seats', changed });
  }

  private watchDeadline(): void {
    clearTimeout(this.expiryTimer);
    if (!this.hold?.expiresAt || this.closed) return;
    const left = Date.parse(this.hold.expiresAt) - this.now();
    this.expiryTimer = setTimeout(
      () => {
        // The clock may have been corrected, or the delay cut short, since it was set.
        if (Date.parse(this.hold?.expiresAt ?? '') > this.now()) this.watchDeadline();
        else this.expire();
      },
      Math.min(MAX_DELAY, Math.max(0, left) + GRACE),
    );
  }

  private expire(): void {
    const seats = [...this.basket()];
    if (seats.length === 0) return;
    this.hold = null;
    this.emit({ type: 'expired', seats });
    void this.refresh();
  }

  private readonly onVisibility = (): void => {
    if (document.visibilityState === 'visible') void this.refresh();
    else clearTimeout(this.pollTimer);
  };

  private schedule(): void {
    clearTimeout(this.pollTimer);
    if (this.closed || this.pollMs <= 0) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    this.pollTimer = setTimeout(() => void this.refresh(), this.pollMs);
  }

  private basket(): number[] {
    return this.hold?.seats.map((line) => line.seat) ?? [];
  }

  private draw(): SeatView {
    const basket = this.basket();
    const booked = this.bookedSeats.length;
    const owned = basket.length + (this.options.limitCountsBooked === false ? 0 : booked);
    return {
      status: this.status,
      hold: this.hold,
      basket,
      booked,
      room: Math.max(0, this.options.limit - owned),
      busy: this.busy,
    };
  }

  private emit(event: SeatEvent): void {
    this.current = this.draw();
    for (const listener of [...this.listeners]) listener(event);
  }
}
