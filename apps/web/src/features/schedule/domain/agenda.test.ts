import { describe, expect, it } from "vitest";
import { sampleBookings } from "../api/samples";
import type { ScheduleItem } from "../api/types";
import {
  dayOf,
  endsNextDay,
  groupByDay,
  isPending,
  needingAttention,
  neverConfirmed,
  nowIndex,
  phaseOf,
  splitUpcoming,
  summarize,
  withCalledOff,
} from "./agenda";
import { fromPitchBooking, fromTicketOrder, inScope } from "./derive";

// 23 December 2026, 14:20 in Riyadh.
const now = Date.parse("2026-12-23T11:20:00Z");
const { ticketOrders, pitchBookings } = sampleBookings(now);
const items = [
  ...ticketOrders.map((order) => fromTicketOrder(order, now)),
  ...pitchBookings.map((booking) => fromPitchBooking(booking, now)),
];
const byCode = (code: string) => items.find((item) => item.code === code) as ScheduleItem;

describe("schedule items from bookings", () => {
  it("describes a ticket order", () => {
    expect(byCode("MQ-SMPL-AAA2")).toMatchObject({
      kind: "match",
      status: "confirmed",
      title: { ar: "صقور الواحة × نجوم المرسى", en: "Oasis Falcons v Marsa Stars" },
      startsAt: "2026-12-26T17:00:00Z",
      endsAt: "2026-12-26T19:00:00.000Z",
      quantity: 2,
      totalMinor: 52_500,
      deadlineAt: null,
      confirmedAt: "2026-12-22T09:20:00Z",
      notice: null,
      path: "/bookings/tickets/00000001-0000-4000-8000-000000000001",
    });
  });

  it("describes a pitch booking and keeps its deadline while unpaid", () => {
    expect(byCode("ML-SMPL-BBB3")).toMatchObject({
      kind: "pitch",
      status: "held",
      quantity: 2,
      deadlineAt: "2026-12-23T11:28:00Z",
      confirmedAt: null,
      path: "/bookings/pitches/00000002-0000-4000-8000-000000000002",
    });
  });

  it("lets deadlines and the end of a booking pass without a write", () => {
    const later = now + 20 * 60_000;
    expect(fromTicketOrder(ticketOrders[1]!, later)).toMatchObject({ status: "expired", deadlineAt: null });
    expect(fromPitchBooking(pitchBookings[1]!, later)).toMatchObject({ status: "expired", deadlineAt: null });
    expect(fromPitchBooking(pitchBookings[0]!, now + 86_400_000).status).toBe("completed");
  });

  it("keeps a notice until it is answered, and staff cancellations for good", () => {
    const moved = pitchBookings[2]!;
    expect(fromPitchBooking(moved, now).notice).toBe("moved");
    const accepted = { ...moved, changeNotice: { ...moved.changeNotice!, needsAnswer: false } };
    expect(fromPitchBooking(accepted, now).notice).toBeNull();
    expect(byCode("MQ-SMPL-AAA6").notice).toBe("matchCancelled");
  });

  it("scopes and orders the list like the contract", () => {
    const upcoming = inScope(items, "upcoming", now);
    const past = inScope(items, "past", now);
    expect(upcoming.length + past.length).toBe(items.length);
    expect(upcoming.map((item) => item.startsAt)).toEqual([...upcoming.map((item) => item.startsAt)].sort());
    expect(past.map((item) => item.startsAt)).toEqual([...past.map((item) => item.startsAt)].sort().reverse());
    // An expired booking is past even when its date is ahead...
    expect(past.map((item) => item.code)).toContain("MQ-SMPL-AAA7");
    // ...but one that staff cancelled stays in front of its owner until its time is over.
    const cancelled = byCode("MQ-SMPL-AAA6");
    expect(upcoming).toContain(cancelled);
    expect(inScope(items, "past", Date.parse(cancelled.endsAt))).toContain(cancelled);
    expect(splitUpcoming(upcoming, now).rest).not.toContain(cancelled);
  });
});

describe("past and cancelled bookings", () => {
  const past = inScope(items, "past", now);
  const called = byCode("MQ-SMPL-AAA6");

  it("have what staff cancelled from the moment they cancel it, once and in its place", () => {
    expect(past).not.toContain(called);
    const shown = withCalledOff(past, items, now);
    expect(shown.filter((item) => item.id === called.id)).toEqual([called]);
    expect(shown).toHaveLength(past.length + 1);
    expect(shown.map((item) => item.startsAt)).toEqual([...shown.map((item) => item.startsAt)].sort().reverse());
    // The server lists it here itself once its time is over.
    const later = Date.parse(called.endsAt);
    expect(withCalledOff(inScope(items, "past", later), items, later).filter((item) => item.id === called.id)).toHaveLength(1);
  });

  it("have nothing that will still take place, moved or not", () => {
    const codes = withCalledOff([], items, now).map((item) => item.code);
    expect(codes).toEqual([called.code]);
    expect(splitUpcoming([called], now)).toEqual({ next: null, rest: [] });
  });
});

describe("holds that never became a booking", () => {
  const givenUp = { ...ticketOrders[1]!, status: "cancelled" as const };
  const cancelled = byCode("ML-SMPL-BBB6");

  it("are those that ran out and those that their owner gave up", () => {
    expect(items.filter(neverConfirmed).map((item) => item.code)).toEqual(["MQ-SMPL-AAA7"]);
    expect(neverConfirmed(fromTicketOrder(givenUp, now))).toBe(true);
    expect(neverConfirmed(fromPitchBooking({ ...pitchBookings[1]!, status: "cancelled" }, now))).toBe(true);
  });

  it("are not the bookings that were confirmed first", () => {
    expect(cancelled).toMatchObject({ status: "cancelled", confirmedAt: expect.any(String) });
    expect(neverConfirmed(cancelled)).toBe(false);
  });

  it("are not those that staff ended: their owner has to hear of it", () => {
    const item = fromTicketOrder(givenUp, now);
    expect(neverConfirmed({ ...item, notice: "cancelledByStaff" })).toBe(false);
    expect(neverConfirmed({ ...item, notice: "matchCancelled" })).toBe(false);
    expect(neverConfirmed({ ...item, status: "pendingPayment" })).toBe(false);
  });
});

describe("agenda", () => {
  it("groups by the day of the place", () => {
    const groups = groupByDay(items);
    expect(groups.map((group) => group.date)).toEqual([...groups.map((group) => group.date)].sort());
    const busy = groups.find((group) => group.date === "2026-12-26");
    expect(busy?.items.map((item) => item.code)).toEqual(["ML-SMPL-BBB9", "MQ-SMPL-AAA2"]);
  });

  it("puts a late booking on the evening it starts", () => {
    const late = byCode("ML-SMPL-BBB8");
    expect(late.startsAt).toBe("2026-12-31T20:00:00Z");
    expect(dayOf(late)).toBe("2026-12-31");
    expect(endsNextDay(late)).toBe(true);
    expect(endsNextDay({ ...late, endsAt: "2026-12-31T21:00:00Z" })).toBe(false);
  });

  it("knows where each item stands", () => {
    const item = byCode("ML-SMPL-BBB2");
    const start = Date.parse(item.startsAt);
    expect(phaseOf(item, now)).toBe("ahead");
    expect(phaseOf(item, start)).toBe("ongoing");
    expect(phaseOf(item, Date.parse(item.endsAt))).toBe("ended");
    expect(phaseOf(byCode("ML-SMPL-BBB6"), now)).toBe("void");
    expect(phaseOf(byCode("ML-SMPL-BBB7"), now)).toBe("ended");
  });

  it("places the now line before the first item still to start", () => {
    const day = groupByDay(items).find((group) => group.date === "2026-12-26")!.items;
    const [first, second] = day.map((item) => Date.parse(item.startsAt)) as [number, number];
    expect(nowIndex(day, first - 1)).toBe(0);
    expect(nowIndex(day, first)).toBe(1);
    expect(nowIndex(day, second)).toBe(2);
    expect(nowIndex([], now)).toBe(0);
  });

  it("counts what a day holds, leaving out what will not happen", () => {
    expect(summarize([byCode("ML-SMPL-BBB9"), byCode("MQ-SMPL-AAA2")])).toEqual({
      total: 2,
      matches: 1,
      pitches: 1,
      attention: false,
    });
    expect(summarize([byCode("MQ-SMPL-AAA6")])).toEqual({ total: 0, matches: 0, pitches: 0, attention: true });
  });

  it("separates what is next, unpaid or changed by staff", () => {
    const { next, rest } = splitUpcoming(items, now);
    expect(next?.code).toBe("ML-SMPL-BBB2");
    expect(rest.every((item) => item.status === "confirmed")).toBe(true);
    expect(items.filter((item) => isPending(item, now)).map((item) => item.code)).toEqual([
      "MQ-SMPL-AAA3",
      "ML-SMPL-BBB3",
    ]);
    expect(items.filter((item) => isPending(item, now + 600_000))).toEqual([]);
    expect(needingAttention(items, now).map((item) => item.code)).toEqual([
      "ML-SMPL-BBB4",
      "MQ-SMPL-AAA6",
      "MQ-SMPL-AAA4",
    ]);
  });
});
