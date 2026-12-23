import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HoldRefused, SeatSession, type SeatEvent, type SeatHold, type SeatSnapshot, type SeatSource } from '../src/data/seatSession';
import { encodeSeats } from '../src/domain/bitset';
import { SEAT_FREE, SEAT_MINE, SEAT_SOLD } from '../src/domain/layout';

const SEATS = 40;
const MINUTE = 60_000;

/** A server small enough to read: one visitor, and everybody else in `others`. */
class FakeServer implements SeatSource {
  revision = 1;
  others = new Set<number>([3, 4]);
  held: number[] = [];
  booked: number[] = [];
  expiresAt: string | null = null;
  calls: string[] = [];
  /** Answers wait for this, so that a test can have them cross. */
  gate: Promise<void> = Promise.resolve();
  offline = false;

  async seats(has: number | null, signal: AbortSignal): Promise<SeatSnapshot | null> {
    this.calls.push('seats');
    if (this.offline) throw new Error('offline');
    this.letGo();
    const answer =
      has === this.revision
        ? null
        : {
            revision: this.revision,
            taken: encodeSeats((i) => this.others.has(i) || this.held.includes(i), SEATS),
            mine: { held: [...this.held], holdExpiresAt: this.expiresAt, booked: [...this.booked] },
          };
    await this.gate;
    signal.throwIfAborted();
    return answer;
  }

  async currentHold(): Promise<SeatHold | null> {
    this.calls.push('currentHold');
    return this.priced();
  }

  async hold(seats: number[]): Promise<SeatHold | null> {
    this.calls.push(`hold ${seats.join(',')}`);
    if (this.offline) throw new Error('offline');
    await this.gate;
    const clash = seats.filter((seat) => this.others.has(seat));
    if (clash.length > 0) throw new HoldRefused('taken', clash);
    if (this.held.length === 0) this.expiresAt = new Date(Date.now() + 10 * MINUTE).toISOString();
    if (seats.length === 0) this.expiresAt = null;
    this.held = [...seats];
    this.revision++;
    return this.priced();
  }

  take(...seats: number[]): void {
    for (const seat of seats) this.others.add(seat);
    this.revision++;
  }

  private letGo(): void {
    if (!this.expiresAt || Date.parse(this.expiresAt) > Date.now()) return;
    this.held = [];
    this.expiresAt = null;
    this.revision++;
  }

  private priced(): SeatHold | null {
    if (this.held.length === 0) return null;
    return {
      seats: this.held.map((seat) => ({ seat, priceMinor: 100, feeMinor: 5, totalMinor: 105 })),
      expiresAt: this.expiresAt,
      pricing: { subtotalMinor: this.held.length * 100, feesMinor: this.held.length * 5, totalMinor: this.held.length * 105 },
    };
  }
}

function setUp(limit = 6) {
  const server = new FakeServer();
  const session = new SeatSession(SEATS, server, { limit });
  const events: SeatEvent[] = [];
  session.subscribe((event) => events.push(event));
  return { server, session, events };
}

/** Lets promises settle without moving the clock. */
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2027-01-10T12:00:00Z') });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('availability', () => {
  it('knows sold, free and booked seats, and counts held ones as free', async () => {
    const { server, session } = setUp();
    server.booked = [7];
    server.others.add(7);
    server.held = [8];
    server.expiresAt = new Date(Date.now() + MINUTE).toISOString();
    await session.open();
    const { status, basket, booked, room } = session.view;
    expect([status[3], status[5], status[7], status[8]]).toEqual([SEAT_SOLD, SEAT_FREE, SEAT_MINE, SEAT_FREE]);
    expect(basket).toEqual([8]);
    expect(booked).toBe(1);
    expect(room).toBe(4);
    session.close();
  });

  it('looks again every eight seconds and reports only what changed', async () => {
    const { server, session, events } = setUp();
    await session.open();
    events.length = 0;
    server.take(10, 11);
    await vi.advanceTimersByTimeAsync(7_900);
    expect(events).toEqual([]);
    await vi.advanceTimersByTimeAsync(200);
    expect(events).toEqual([{ type: 'seats', changed: [10, 11] }]);
    expect(session.view.status[10]).toBe(SEAT_SOLD);
    session.close();
  });

  it('frees seats that others let go of', async () => {
    const { server, session, events } = setUp();
    await session.open();
    server.others.delete(3);
    server.revision++;
    await vi.advanceTimersByTimeAsync(8_000);
    expect(events).toContainEqual({ type: 'seats', changed: [3] });
    expect(session.view.status[3]).toBe(SEAT_FREE);
    session.close();
  });

  it('keeps going after the connection was lost', async () => {
    const { server, session } = setUp();
    await session.open();
    server.offline = true;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(session.view.status[3]).toBe(SEAT_SOLD);
    server.offline = false;
    server.take(12);
    await vi.advanceTimersByTimeAsync(8_000);
    expect(session.view.status[12]).toBe(SEAT_SOLD);
    session.close();
  });

  it('can be opened again after failing the first time', async () => {
    const { server, session } = setUp();
    server.offline = true;
    await expect(session.open()).rejects.toThrow('offline');
    server.offline = false;
    await session.open();
    expect(session.view.status[3]).toBe(SEAT_SOLD);
    session.close();
  });

  it('stops asking once closed', async () => {
    const { server, session } = setUp();
    await session.open();
    session.close();
    server.calls = [];
    await vi.advanceTimersByTimeAsync(60_000);
    expect(server.calls).toEqual([]);
  });
});

describe('the basket', () => {
  it('is what the server answers, prices included', async () => {
    const { session } = setUp();
    await session.open();
    await session.setHold([1, 2]);
    expect(session.view.basket).toEqual([1, 2]);
    expect(session.view.hold?.pricing.totalMinor).toBe(210);
    expect(session.view.room).toBe(4);
    expect(session.view.busy).toBe(false);
    session.close();
  });

  it('stays as it was when a seat was taken, and marks that seat', async () => {
    const { server, session, events } = setUp();
    await session.open();
    await session.setHold([1]);
    server.take(2);
    events.length = 0;
    await expect(session.setHold([1, 2])).rejects.toMatchObject({ name: 'HoldRefused', seats: [2] });
    expect(session.view.basket).toEqual([1]);
    expect(session.view.status[2]).toBe(SEAT_SOLD);
    expect(events).toContainEqual({ type: 'seats', changed: [2] });
    session.close();
  });

  it('ignores a second change while the first is on its way', async () => {
    const { server, session } = setUp();
    await session.open();
    server.calls = [];
    const first = session.setHold([1]);
    expect(session.view.busy).toBe(true);
    const second = session.setHold([1, 2]);
    await Promise.all([first, second]);
    expect(server.calls.filter((call) => call.startsWith('hold'))).toEqual(['hold 1']);
    session.close();
  });

  it('is not undone by availability asked for before it changed', async () => {
    const { server, session, events } = setUp();
    await session.open();
    let open = () => {};
    server.revision++;
    server.gate = new Promise((resolve) => (open = resolve));
    const look = session.refresh();
    const change = session.setHold([1]);
    events.length = 0;
    open();
    await Promise.all([look, change]);
    await settle();
    expect(session.view.basket).toEqual([1]);
    expect(events.every((event) => event.type === 'hold')).toBe(true);
    session.close();
  });

  it('does not lose availability whose answer was overtaken by a change', async () => {
    const { server, session } = setUp();
    await session.open();
    let open = () => {};
    server.take(20);
    server.gate = new Promise((resolve) => (open = resolve));
    const look = session.refresh();
    const change = session.setHold([1]);
    open();
    await Promise.all([look, change]);
    await settle();
    expect(session.view.status[20]).toBe(SEAT_SOLD);
    session.close();
  });

  it('follows a change made in another tab', async () => {
    const { server, session, events } = setUp();
    await session.open();
    await session.setHold([1]);
    await settle();
    await server.hold([1, 5]);
    events.length = 0;
    await vi.advanceTimersByTimeAsync(8_000);
    expect(session.view.basket).toEqual([1, 5]);
    expect(events).toContainEqual({ type: 'hold' });
    session.close();
  });
});

describe('the deadline', () => {
  it('does not move when seats are added, and lets go of them when it passes', async () => {
    const { session, events } = setUp();
    await session.open();
    await session.setHold([1]);
    const { expiresAt } = session.view.hold!;
    await vi.advanceTimersByTimeAsync(9 * MINUTE);
    await session.setHold([1, 2]);
    expect(session.view.hold?.expiresAt).toBe(expiresAt);
    events.length = 0;
    await vi.advanceTimersByTimeAsync(MINUTE + 1_000);
    expect(events.filter((event) => event.type === 'expired')).toEqual([{ type: 'expired', seats: [1, 2] }]);
    expect(session.view.hold).toBeNull();
    expect(session.view.status[1]).toBe(SEAT_FREE);
    session.close();
  });

  it('is measured with the clock of the server', async () => {
    const server = new FakeServer();
    // This computer is three minutes behind.
    const session = new SeatSession(SEATS, server, { limit: 6, now: () => Date.now() + 3 * MINUTE });
    await session.open();
    await session.setHold([1]);
    await vi.advanceTimersByTimeAsync(7 * MINUTE + 1_000);
    expect(session.view.hold).toBeNull();
    session.close();
  });

  it('never fires for seats without one', async () => {
    const { server, session, events } = setUp();
    await session.open();
    await session.setHold([1]);
    server.expiresAt = null;
    await session.setHold([1, 2]);
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    expect(events.some((event) => event.type === 'expired')).toBe(false);
    session.close();
  });
});
