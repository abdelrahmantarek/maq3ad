import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isApiError, mockClear, mockKeys, mockRead, mockWrite } from "@/lib/api";
import { addDays, instantOf, isoOf } from "../domain/zoned-time";
import { mockPitches as api, mockPitchKeys } from "./mock";
import { pitches } from "./mock-catalogue";
import { dayOf, slotsOfDay } from "./mock-schedule";
import type { Availability, CheckoutInput, PitchBooking, Slot } from "./types";

const zone = "Asia/Riyadh";
const at = (date: string, time: string) => instantOf(date, time, zone);
const pitch = pitches[0]!;
const today = "2027-01-20";

let counter = 0;
const id = () => `request-${String(++counter).padStart(4, "0")}`;
const minutes = (n: number) => vi.setSystemTime(Date.now() + n * 60_000);
const contact = { name: "Sample Visitor", phone: "+201000000000" };
const details = (): CheckoutInput => ({
  contact,
  players: 8,
  note: "Two balls, please",
  acceptance: { terms: true, termsVersion: "1" },
  requestId: id(),
});
async function codeOf(call: Promise<unknown>): Promise<string> {
  try {
    await call;
    return "ok";
  } catch (error) {
    return isApiError(error) ? error.code : String(error);
  }
}

const twoWeeks = (): Promise<Availability> => api.getAvailability(pitch.id, { from: today, days: 14 });
/** Starts of `count` consecutive free hours, at least `hoursAhead` from now. */
async function freeStart(count: number, hoursAhead = 24): Promise<Slot> {
  const { days } = await twoWeeks();
  for (const day of days) {
    const index = day.slots.findIndex(
      (slot, i) =>
        Date.parse(slot.startsAt) >= Date.now() + hoursAhead * 3_600_000 &&
        day.slots.slice(i, i + count).length === count &&
        day.slots.slice(i, i + count).every((next) => next.status === "free"),
    );
    if (index >= 0) return day.slots[index]!;
  }
  throw new Error("no free hours");
}
const hold = async (count = 2, hoursAhead = 24) =>
  api.createBooking({
    pitchId: pitch.id,
    startsAt: (await freeStart(count, hoursAhead)).startsAt,
    slots: count,
    requestId: id(),
  });
async function confirmed(count = 2, hoursAhead = 24): Promise<PitchBooking> {
  const booking = await hold(count, hoursAhead);
  const pending = await api.checkoutBooking(booking.id, details());
  await api.payDemo(pending.payment!.id, { outcome: "succeed", requestId: id() });
  return api.getBooking(booking.id);
}

beforeEach(() => {
  mockClear();
  mockWrite(mockKeys.user, { id: "guest" });
  mockWrite(mockPitchKeys.scenario, { latencyMs: 0 });
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at(today, "09:30"));
});
afterEach(() => vi.useRealTimers());

describe("catalogue", () => {
  it("has the eight pitches with fee-included prices", async () => {
    const all = await api.listPitches({ pageSize: 100 });
    expect(all.total).toBe(8);
    expect(new Set(all.items.map((item) => item.id)).size).toBe(8);
    const first = all.items[0]!;
    expect(first.offPeak).toEqual({ priceMinor: 30_000, feeMinor: 1_500, totalMinor: 31_500 });
    expect(first.peak.totalMinor).toBe(47_250);
    expect(first.fromTotalMinor).toBe(31_500);
    expect(first).not.toHaveProperty("policy");
  });

  it("filters, pages and answers 404 for an unknown pitch", async () => {
    expect((await api.listPitches({ sport: "tennis" })).total).toBe(2);
    expect((await api.listPitches({ areaId: "nope" })).total).toBe(0);
    const page = await api.listPitches({ page: 2, pageSize: 5 });
    expect([page.items.length, page.total]).toEqual([3, 8]);
    expect(await codeOf(api.getPitch("nope"))).toBe("not_found");
  });
});

describe("availability", () => {
  it("covers two weeks in every state, without saying who booked", async () => {
    await hold();
    const { days } = await twoWeeks();
    expect(days.map((day) => day.date)).toEqual(Array.from({ length: 14 }, (_, i) => addDays(today, i)));
    const statuses = new Set(days.flatMap((day) => day.slots.map((slot) => slot.status)));
    expect(statuses).toEqual(new Set(["free", "taken", "past", "blocked", "mine"]));
  });

  it("closes an hour once it has started", async () => {
    vi.setSystemTime(at(today, "10:00"));
    const { days } = await twoWeeks();
    const past = days[0]!.slots.filter((slot) => slot.status === "past").map((slot) => slot.localStart);
    expect(past).toEqual(["08:00", "09:00", "10:00"]);
  });

  it("charges peak prices in the evening and at the weekend", () => {
    const peaks = (date: string) => slotsOfDay(pitch, date).filter((slot) => slot.peak).length;
    expect(peaks("2027-01-20")).toBe(7);
    expect(peaks("2027-01-22")).toBe(16);
  });

  // The clocks of Riyadh never change, but the contract leaves room for a place where they do.
  it("follows the clock changes: one hour less in spring, one more in autumn", () => {
    const facility = { ...pitch.facility, timeZone: "Africa/Cairo" };
    const late = { ...pitch, facility, openingHours: pitch.openingHours.map((h) => ({ ...h, opens: "20:00", closes: "03:00" })) };
    const hours = (date: string) => slotsOfDay(late, date).map((slot) => slot.localStart);
    expect(hours("2027-01-20")).toEqual(["20:00", "21:00", "22:00", "23:00", "00:00", "01:00", "02:00"]);
    expect(hours("2027-04-29")).toEqual(["20:00", "21:00", "22:00", "23:00", "01:00", "02:00"]);
    expect(hours("2027-10-28")).toEqual(["20:00", "21:00", "22:00", "23:00", "23:00", "00:00", "01:00", "02:00"]);
    const starts = slotsOfDay(late, "2027-10-28").map((slot) => slot.startsAt);
    expect(new Set(starts).size).toBe(8);
  });

  it("marks a day without opening hours as closed", () => {
    const rest = { ...pitch, openingHours: [] };
    const nobody = { now: Date.now(), mine: new Set<string>(), taken: new Set<string>() };
    expect(dayOf(rest, today, nobody)).toMatchObject({ closed: true, slots: [] });
  });

  it("rejects ranges the contract does not allow", async () => {
    for (const range of [{ from: today, days: 15 }, { from: today, days: 0 }, { from: "2027-02-30", days: 1 }]) {
      expect(await codeOf(api.getAvailability(pitch.id, range))).toBe("validation_failed");
    }
  });
});

describe("holding hours", () => {
  it("needs a session", async () => {
    const slot = await freeStart(1);
    mockWrite(mockKeys.user, null);
    expect(await codeOf(api.createBooking({ pitchId: pitch.id, startsAt: slot.startsAt, slots: 1, requestId: id() }))).toBe(
      "unauthenticated",
    );
  });

  it("holds for ten minutes, shows as mine and is stored for the other features", async () => {
    const booking = await hold(2);
    expect(booking).toMatchObject({ status: "held", slots: 2, contact: null, payment: null, canCancel: true });
    expect(booking.code).toMatch(/^ML-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(Date.parse(booking.holdExpiresAt!) - Date.now()).toBe(600_000);
    expect(Date.parse(booking.startsAt) - Date.parse(booking.cancelDeadlineAt)).toBe(6 * 3_600_000);
    expect(booking.pricing.totalMinor).toBe(booking.pricing.subtotalMinor + booking.pricing.feesMinor);
    const { days } = await twoWeeks();
    const mine = days.flatMap((day) => day.slots).filter((slot) => slot.status === "mine");
    expect(mine.map((slot) => slot.startsAt)).toEqual(booking.lines.map((line) => line.startsAt));
    expect(mockRead<PitchBooking[]>(mockKeys.pitchBookings, [])[0]?.id).toBe(booking.id);
  });

  it("answers a repeated request with the same booking and refuses a reused id", async () => {
    const slot = await freeStart(2);
    const wanted = { pitchId: pitch.id, startsAt: slot.startsAt, slots: 2, requestId: id() };
    const first = await api.createBooking(wanted);
    expect((await api.createBooking(wanted)).id).toBe(first.id);
    expect((await api.listBookings()).total).toBe(1);
    expect(await codeOf(api.createBooking({ ...wanted, slots: 1 }))).toBe("request_mismatch");
  });

  it("releases the earlier hold on the same pitch, even for overlapping hours", async () => {
    const first = await hold(2);
    const second = await api.createBooking({ pitchId: pitch.id, startsAt: first.startsAt, slots: 1, requestId: id() });
    expect(second.status).toBe("held");
    expect((await api.getBooking(first.id)).status).toBe("cancelled");
  });

  it("allows two unpaid bookings at a time", async () => {
    const others = pitches.slice(1, 4);
    const results: string[] = [];
    for (const other of others) {
      const { days } = await api.getAvailability(other.id, { from: addDays(today, 1), days: 1 });
      const slot = days[0]!.slots.find((item) => item.status === "free")!;
      results.push(await codeOf(api.createBooking({ pitchId: other.id, startsAt: slot.startsAt, slots: 1, requestId: id() })));
    }
    expect(results).toEqual(["ok", "ok", "too_many_holds"]);
  });

  it("explains what cannot be booked", async () => {
    const wanted = (startsAt: number, slots = 1) =>
      codeOf(api.createBooking({ pitchId: pitch.id, startsAt: isoOf(startsAt), slots, requestId: id() }));
    expect(await wanted(at(addDays(today, 1), "05:00"))).toBe("outside_opening_hours");
    expect(await wanted(at(addDays(today, 1), "10:30"))).toBe("invalid_slot_start");
    expect(await wanted(at(addDays(today, 1), "23:00"), 2)).toBe("outside_opening_hours");
    expect(await wanted(at(today, "09:00"))).toBe("slot_in_past");
    expect(await wanted(at(addDays(today, 14), "10:00"))).toBe("too_far_ahead");
    expect(await wanted(at(addDays(today, 1), "10:00"), 5)).toBe("too_many_slots");
    expect(await wanted(at(addDays(today, 1), "10:00"), 0)).toBe("validation_failed");
  });

  it("loses the race when asked to, and keeps the earlier hold", async () => {
    const earlier = await hold(1);
    const slot = await freeStart(2, 48);
    mockWrite(mockPitchKeys.scenario, { latencyMs: 0, takeNextHold: true });
    const attempt = api.createBooking({ pitchId: pitch.id, startsAt: slot.startsAt, slots: 2, requestId: id() });
    expect(await codeOf(attempt)).toBe("slot_unavailable");
    expect((await api.getBooking(earlier.id)).status).toBe("held");
    const { days } = await twoWeeks();
    expect(days.flatMap((day) => day.slots).find((item) => item.startsAt === slot.startsAt)?.status).toBe("taken");
  });

  it("plays a lost connection once", async () => {
    mockWrite(mockPitchKeys.scenario, { latencyMs: 0, dropNext: ["getAvailability"] });
    expect(await codeOf(twoWeeks())).toBe("network_error");
    expect(await codeOf(twoWeeks())).toBe("ok");
  });
});

describe("checkout and payment", () => {
  it("confirms after a declined attempt, with the same amount everywhere", async () => {
    const booking = await hold(3);
    const pending = await api.checkoutBooking(booking.id, details());
    expect(pending).toMatchObject({ status: "pendingPayment", holdExpiresAt: null, contact, players: 8 });
    expect(Date.parse(pending.paymentDueAt!) - Date.now()).toBe(300_000);
    const payment = pending.payment!;
    const declined = await api.payDemo(payment.id, { outcome: "decline", requestId: id() });
    expect(declined).toMatchObject({ declined: true, payment: { status: "pending", attempts: 1 } });
    const paid = await api.payDemo(payment.id, { outcome: "succeed", requestId: id() });
    expect(paid).toMatchObject({ declined: false, subject: { kind: "pitch", id: booking.id, status: "confirmed" } });
    const done = await api.getBooking(booking.id);
    expect(done).toMatchObject({ status: "confirmed", canCancel: true, canReschedule: true, paymentDueAt: null });
    expect([booking.pricing.totalMinor, payment.amountMinor, paid.payment.amountMinor, done.refundableMinor]).toEqual(
      Array(4).fill(done.pricing.totalMinor),
    );
  });

  it("does not charge twice for a double click", async () => {
    const pending = await api.checkoutBooking((await hold()).id, details());
    const input = { outcome: "succeed" as const, requestId: id() };
    await api.payDemo(pending.payment!.id, input);
    const again = await api.payDemo(pending.payment!.id, input);
    expect(again.payment).toMatchObject({ status: "succeeded", attempts: 1 });
    expect(await codeOf(api.payDemo(pending.payment!.id, { outcome: "succeed", requestId: id() }))).toBe(
      "payment_not_pending",
    );
  });

  it("expires a hold and an unpaid booking, and frees their hours", async () => {
    const held = await hold();
    minutes(10);
    expect((await api.getBooking(held.id)).status).toBe("expired");
    expect(await codeOf(api.checkoutBooking(held.id, details()))).toBe("booking_not_payable");
    const pending = await api.checkoutBooking((await hold()).id, details());
    minutes(5);
    expect(await codeOf(api.payDemo(pending.payment!.id, { outcome: "succeed", requestId: id() }))).toBe("payment_expired");
    const { days } = await twoWeeks();
    expect(days.flatMap((day) => day.slots).some((slot) => slot.status === "mine")).toBe(false);
  });

  it("checks what people type", async () => {
    const booking = await hold();
    const wrong = { ...details(), contact: { name: " ", phone: "12" }, note: "x".repeat(201) };
    const error = await api.checkoutBooking(booking.id, wrong).catch((reason: unknown) => reason);
    expect(isApiError(error, "validation_failed") && error.fieldErrors.map((item) => item.field)).toEqual([
      "contact.name",
      "contact.phone",
      "note",
    ]);
  });
});

describe("after booking", () => {
  it("refunds the whole total inside the window", async () => {
    const booking = await confirmed();
    const cancelled = await api.cancelBooking(booking.id, { requestId: id() });
    expect(cancelled).toMatchObject({
      status: "cancelled",
      refundedMinor: booking.pricing.totalMinor,
      refundableMinor: 0,
      canCancel: false,
      payment: { status: "refunded" },
    });
    expect(await codeOf(api.cancelBooking(booking.id, { requestId: id() }))).toBe("booking_not_cancellable");
  });

  it("closes the window six hours ahead, and says so from the hold on", async () => {
    vi.setSystemTime(at(today, "12:30"));
    const slot = (await twoWeeks()).days[0]!.slots.find((item) => item.status === "free")!;
    const held = await api.createBooking({ pitchId: pitch.id, startsAt: slot.startsAt, slots: 1, requestId: id() });
    expect(held.cancellableAfterPayment).toBe(false);
    const pending = await api.checkoutBooking(held.id, details());
    await api.payDemo(pending.payment!.id, { outcome: "succeed", requestId: id() });
    expect(await api.getBooking(held.id)).toMatchObject({ canCancel: false, canReschedule: false, refundableMinor: 0 });
    expect(await codeOf(api.cancelBooking(held.id, { requestId: id() }))).toBe("cancel_window_closed");
  });

  it("lets a customer accept a change by staff, or cancel it after the window", async () => {
    const booking = await confirmed();
    vi.setSystemTime(Date.parse(booking.startsAt) - 3_600_000);
    const notice = { kind: "moved", reason: "Lights", at: booking.createdAt, previousStartsAt: booking.startsAt, needsAnswer: true };
    mockWrite(mockKeys.pitchBookings, [{ ...booking, changeNotice: notice }]);
    expect(await api.getBooking(booking.id)).toMatchObject({ canCancel: true, refundableMinor: booking.pricing.totalMinor });
    const accepted = await api.acceptChange(booking.id, { requestId: id() });
    expect(accepted).toMatchObject({ canCancel: false, changeNotice: { needsAnswer: false } });
    expect(await codeOf(api.acceptChange(booking.id, { requestId: id() }))).toBe("no_pending_change");
  });

  it("moves to another time of the same price only", async () => {
    const booking = await confirmed(1);
    const slots = (await twoWeeks()).days.flatMap((day) => day.slots).filter((slot) => slot.status === "free");
    const same = slots.findLast((slot) => slot.totalMinor === booking.pricing.totalMinor)!;
    const other = slots.findLast((slot) => slot.totalMinor !== booking.pricing.totalMinor)!;
    const move = (startsAt: string, version = booking.version) =>
      api.rescheduleBooking(booking.id, { startsAt, version, requestId: id() });
    expect(await codeOf(move(other.startsAt))).toBe("price_differs");
    expect(await codeOf(move(same.startsAt, booking.version - 1))).toBe("version_conflict");
    expect(await move(same.startsAt)).toMatchObject({ startsAt: same.startsAt, version: booking.version + 1 });
  });

  it("completes by itself, and hides bookings that are not there", async () => {
    const booking = await confirmed();
    vi.setSystemTime(Date.parse(booking.endsAt));
    expect((await api.getBooking(booking.id)).status).toBe("completed");
    expect(await codeOf(api.getBooking("missing"))).toBe("not_found");
  });

  it("survives damaged storage", async () => {
    mockWrite(mockKeys.pitchBookings, [null, { id: "x" }, 4]);
    expect((await api.listBookings()).total).toBe(0);
    mockWrite(mockKeys.pitchBookings, "nonsense");
    expect((await api.listBookings()).total).toBe(0);
  });

  it("offers the booking as a calendar file with its number", async () => {
    const booking = await confirmed();
    const file = decodeURIComponent(api.calendarHref(booking, "ar").split(",").slice(1).join(","));
    expect(file).toContain(`DTSTART:${booking.startsAt.replace(/[-:]/g, "")}`);
    expect(file.replace(/\r\n /g, "")).toContain(`DESCRIPTION:${booking.code}`);
    const longest = Math.max(...file.split("\r\n").map((line) => new TextEncoder().encode(line).length));
    expect(longest).toBeLessThanOrEqual(75);
  });
});
