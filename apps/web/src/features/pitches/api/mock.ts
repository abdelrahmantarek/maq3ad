import { ApiError, mockDelay, mockKeys, mockRead, mockWrite } from "@/lib/api";
import { addDays, isDateKey, isoOf, localParts } from "../domain/zoned-time";
import { filterPitches, noFilters } from "../domain/filters";
import { bookingToIcs } from "../domain/ics";
import { areas, pitches, summaryOf, type MockPitch } from "./mock-catalogue";
import { dayOf, findSlot, statusOf, type Occupancy, type PlainSlot } from "./mock-schedule";
import type {
  BookingLine,
  DemoPaymentResult,
  Paged,
  PitchBooking,
  PitchesApi,
  Pricing,
} from "./types";

/**
 * The contract's rules, played by the browser: holds that really expire, one live booking per
 * slot, idempotent writes, the cancellation window. Bookings are kept under
 * `mockKeys.pitchBookings` in the contract's own shape, where other features read them.
 */

export const mockPitchKeys = {
  /** `PitchScenario`: what the next calls should run into. */
  scenario: "pitch-scenario",
  /** `${pitchId}|${startsAt}` of slots other customers took during this visit. */
  taken: "pitch-taken",
  /** requestId -> what it did, so that repeating a call repeats its answer. */
  requests: "pitch-requests",
} as const;

/** Set it from a test or the console: localStorage["mq-mock:pitch-scenario"] = JSON. */
export type PitchScenario = {
  /** Someone else takes the wanted slots just before the next hold. */
  takeNextHold?: boolean;
  /** The next call of each named operation never reaches the server. */
  dropNext?: (keyof PitchesApi)[];
  /** Closing time to use instead of each pitch's own, e.g. "02:00". */
  closes?: string;
  latencyMs?: number;
};

type RequestLog = Record<string, { payload: string; bookingId: string; declined?: boolean }>;

const maxUnpaid = 2;
const noteLimit = 200;
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const fail = (status: number, code: string, params?: Record<string, unknown>): never => {
  throw new ApiError({ status, code, message: "", params });
};

const scenario = () => mockRead<PitchScenario>(mockPitchKeys.scenario, {});

/** Waits like a network would, and plays a lost connection when the scenario asks for one. */
async function arrive(operation: keyof PitchesApi, signal?: AbortSignal): Promise<void> {
  const current = scenario();
  await mockDelay(current.latencyMs);
  signal?.throwIfAborted();
  if (current.dropNext?.includes(operation)) {
    mockWrite(mockPitchKeys.scenario, {
      ...current,
      dropNext: current.dropNext.filter((name) => name !== operation),
    });
    fail(0, "network_error");
  }
}

function pitchBy(match: (pitch: MockPitch) => boolean): MockPitch {
  const pitch = pitches.find(match) ?? fail(404, "not_found");
  const { closes } = scenario();
  return closes ? { ...pitch, openingHours: pitch.openingHours.map((day) => ({ ...day, closes })) } : pitch;
}

function requireUser(): void {
  if (mockRead<unknown>(mockKeys.user, null) === null) fail(401, "unauthenticated");
}

const isLive = (booking: PitchBooking) =>
  booking.status === "held" || booking.status === "pendingPayment" || booking.status === "confirmed";
const isUnpaid = (booking: PitchBooking) => booking.status === "held" || booking.status === "pendingPayment";

/** Applies what time alone changes: deadlines that passed and bookings that took place. */
function settle(booking: PitchBooking, now: number): PitchBooking {
  const passed = (iso: string | null) => iso !== null && Date.parse(iso) <= now;
  let next = booking;
  if (
    (booking.status === "held" && passed(booking.holdExpiresAt)) ||
    (booking.status === "pendingPayment" && passed(booking.paymentDueAt))
  ) {
    next = {
      ...booking,
      status: "expired",
      payment: booking.payment && { ...booking.payment, status: "cancelled" },
      version: booking.version + 1,
    };
  } else if (booking.status === "confirmed" && passed(booking.endsAt)) {
    next = { ...booking, status: "completed", version: booking.version + 1 };
  }
  return withRights(next, now);
}

/** The fields the server derives on every read. */
function withRights(booking: PitchBooking, now: number): PitchBooking {
  const inWindow = Date.parse(booking.cancelDeadlineAt) > now;
  const asked = booking.changeNotice?.needsAnswer === true;
  const confirmed = booking.status === "confirmed";
  const paid = booking.payment?.status === "succeeded";
  const canCancel = isUnpaid(booking) || (confirmed && (inWindow || asked));
  return {
    ...booking,
    cancellableAfterPayment: inWindow,
    canCancel,
    canReschedule: confirmed && inWindow && !asked,
    refundableMinor: confirmed && canCancel && paid ? booking.pricing.totalMinor : 0,
    serverTime: isoOf(now),
  };
}

function readBookings(now = Date.now()): PitchBooking[] {
  const stored = mockRead<unknown>(mockKeys.pitchBookings, []);
  if (!Array.isArray(stored)) return [];
  const whole = (item: Partial<PitchBooking> | null) => Boolean(item?.id && item.pitch && item.pricing && item.lines);
  return (stored as PitchBooking[]).filter(whole).map((booking) => settle(booking, now));
}

function save(booking: PitchBooking, all = readBookings()): PitchBooking {
  const next = withRights({ ...booking, version: booking.version + 1 }, Date.now());
  mockWrite(mockKeys.pitchBookings, [next, ...all.filter((item) => item.id !== next.id)]);
  return next;
}

function bookingBy(id: string): PitchBooking {
  requireUser();
  return readBookings().find((booking) => booking.id === id) ?? fail(404, "not_found");
}

function occupancyOf(pitchId: string, bookings: PitchBooking[], now: number): Occupancy {
  const own = bookings.filter((booking) => booking.pitch.id === pitchId && isLive(booking));
  return {
    now,
    mine: new Set(own.flatMap((booking) => booking.lines.map((line) => line.startsAt))),
    taken: new Set(mockRead<string[]>(mockPitchKeys.taken, [])),
  };
}

/** Answers a repeated request with its first result, and refuses a reused id. */
function replay(requestId: string, payload: unknown): { bookingId: string; declined?: boolean } | null {
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(requestId)) fail(400, "validation_failed");
  const known = mockRead<RequestLog>(mockPitchKeys.requests, {})[requestId];
  if (!known) return null;
  if (known.payload !== JSON.stringify(payload)) fail(409, "request_mismatch");
  return known;
}

function remember(requestId: string, payload: unknown, bookingId: string, declined?: boolean): void {
  const log = mockRead<RequestLog>(mockPitchKeys.requests, {});
  mockWrite(mockPitchKeys.requests, {
    ...log,
    [requestId]: { payload: JSON.stringify(payload), bookingId, declined },
  });
}

function reference(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const text = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
  return `ML-${text.slice(0, 4)}-${text.slice(4)}`;
}

function lineOf(slot: PlainSlot): BookingLine {
  const { startsAt, localStart, peak, priceMinor, feeMinor, totalMinor } = slot;
  return { startsAt, localStart, peak, priceMinor, feeMinor, totalMinor };
}

function pricingOf(lines: BookingLine[]): Pricing {
  const sum = (pickAmount: (line: BookingLine) => number) => lines.reduce((total, line) => total + pickAmount(line), 0);
  return {
    subtotalMinor: sum((line) => line.priceMinor),
    feesMinor: sum((line) => line.feeMinor),
    totalMinor: sum((line) => line.totalMinor),
    currency: "EGP",
  };
}

/** The wanted consecutive slots, or the contract's reason why they cannot be booked. */
function wantedSlots(pitch: MockPitch, startsAt: string, count: number, now: number) {
  if (!Number.isInteger(count) || count < 1) fail(400, "validation_failed");
  if (count > pitch.maxSlots) fail(422, "too_many_slots", { max: pitch.maxSlots });
  const start = Date.parse(startsAt);
  if (Number.isNaN(start)) fail(400, "validation_failed");
  const zone = pitch.facility.timeZone;
  const found =
    findSlot(pitch, isoOf(start)) ??
    fail(422, localParts(startsAt, zone).time.endsWith(":00") ? "outside_opening_hours" : "invalid_slot_start");
  if (start <= now) fail(422, "slot_in_past");
  const today = localParts(isoOf(now), zone).date;
  if (found.date >= addDays(today, pitch.policy.bookAheadDays)) fail(422, "too_far_ahead");
  const slots = found.slots.slice(found.index, found.index + count);
  if (slots.length < count) fail(422, "outside_opening_hours");
  return { date: found.date, slots };
}

function pageOf<T>(items: T[], page = 1, pageSize = 20): Paged<T> {
  const size = Math.min(Math.max(pageSize, 1), 100);
  return { items: items.slice((page - 1) * size, page * size), total: items.length, page, pageSize: size };
}

export const mockPitches: PitchesApi = {
  async listAreas(options) {
    await arrive("listAreas", options?.signal);
    return areas;
  },

  async listPitches(query = {}, options) {
    await arrive("listPitches", options?.signal);
    const area = areas.find((item) => item.id === query.areaId);
    const cover = query.indoor === undefined ? null : query.indoor ? "indoor" : "outdoor";
    const matches =
      query.areaId && !area
        ? []
        : filterPitches(pitches.map(summaryOf), {
            ...noFilters,
            sport: query.sport ?? null,
            area: area?.slug ?? null,
            cover,
            q: query.q ?? "",
          });
    return pageOf(matches, query.page, query.pageSize);
  },

  async getPitch(slug, options) {
    await arrive("getPitch", options?.signal);
    return { ...pitchBy((pitch) => pitch.slug === slug), serverTime: isoOf(Date.now()) };
  },

  async getAvailability(pitchId, { from, days }, options) {
    await arrive("getAvailability", options?.signal);
    const pitch = pitchBy((item) => item.id === pitchId);
    if (!isDateKey(from) || !Number.isInteger(days) || days < 1 || days > 14) fail(400, "validation_failed");
    const now = Date.now();
    const occupancy = occupancyOf(pitchId, readBookings(now), now);
    return {
      pitchId,
      timeZone: pitch.facility.timeZone,
      days: Array.from({ length: days }, (_, index) => dayOf(pitch, addDays(from, index), occupancy)),
      serverTime: isoOf(now),
    };
  },

  async createBooking({ requestId, ...wanted }) {
    await arrive("createBooking");
    requireUser();
    const known = replay(requestId, wanted);
    if (known) return bookingBy(known.bookingId);

    const now = Date.now();
    const pitch = pitchBy((item) => item.id === wanted.pitchId);
    const { date, slots } = wantedSlots(pitch, wanted.startsAt, wanted.slots, now);

    const current = scenario();
    if (current.takeNextHold) {
      const lost = slots.map((slot) => `${pitch.id}|${slot.startsAt}`);
      mockWrite(mockPitchKeys.taken, [...mockRead<string[]>(mockPitchKeys.taken, []), ...lost]);
      mockWrite(mockPitchKeys.scenario, { ...current, takeNextHold: false });
    }

    // The earlier hold on this pitch only goes when the new one succeeds.
    const released = readBookings(now).map((booking) =>
      booking.status === "held" && booking.pitch.id === pitch.id
        ? { ...booking, status: "cancelled" as const, cancelledAt: isoOf(now), version: booking.version + 1 }
        : booking,
    );
    if (released.filter(isUnpaid).length >= maxUnpaid) fail(422, "too_many_holds", { max: maxUnpaid });
    const occupancy = occupancyOf(pitch.id, released, now);
    if (slots.some((slot) => statusOf(pitch, date, slot, occupancy) !== "free")) fail(409, "slot_unavailable");

    const first = slots[0] as PlainSlot;
    const last = slots[slots.length - 1] as PlainSlot;
    const lines = slots.map(lineOf);
    const booking = save(
      {
        id: crypto.randomUUID(),
        code: reference(),
        status: "held",
        pitch: summaryOf(pitch),
        startsAt: first.startsAt,
        endsAt: last.endsAt,
        timeZone: pitch.facility.timeZone,
        slots: slots.length,
        lines,
        pricing: pricingOf(lines),
        contact: null,
        players: null,
        note: null,
        holdExpiresAt: isoOf(now + pitch.policy.holdMinutes * 60_000),
        paymentDueAt: null,
        payment: null,
        cancelDeadlineAt: isoOf(Date.parse(first.startsAt) - pitch.policy.cancelUntilHoursBefore * 3_600_000),
        cancellableAfterPayment: true,
        canCancel: true,
        canReschedule: false,
        refundableMinor: 0,
        refundedMinor: null,
        changeNotice: null,
        termsVersion: null,
        createdAt: isoOf(now),
        confirmedAt: null,
        cancelledAt: null,
        version: 0,
        serverTime: isoOf(now),
      },
      released,
    );
    remember(requestId, wanted, booking.id);
    return booking;
  },

  async checkoutBooking(id, { requestId, ...input }) {
    await arrive("checkoutBooking");
    const booking = bookingBy(id);
    if (replay(requestId, { id, ...input })) return booking;
    if (booking.status !== "held") fail(409, "booking_not_payable");

    const errors = [
      input.contact.name.trim().length < 2 && { field: "contact.name", code: "required", message: "" },
      !/^\+?\d{8,15}$/.test(input.contact.phone) && { field: "contact.phone", code: "invalid", message: "" },
      (input.note ?? "").length > noteLimit && { field: "note", code: "too_long", message: "" },
    ].filter((error) => error !== false);
    if (errors.length > 0) throw new ApiError({ status: 400, code: "validation_failed", message: "", errors });
    if (!input.acceptance.terms) fail(422, "validation_failed");

    const now = Date.now();
    const minutes = pitchBy((pitch) => pitch.id === booking.pitch.id).policy.paymentMinutes;
    const next = save({
      ...booking,
      status: "pendingPayment",
      contact: input.contact,
      players: input.players ?? null,
      note: input.note?.trim() || null,
      holdExpiresAt: null,
      paymentDueAt: isoOf(now + minutes * 60_000),
      payment: {
        id: crypto.randomUUID(),
        provider: "demo",
        status: "pending",
        amountMinor: booking.pricing.totalMinor,
        currency: "EGP",
        attempts: 0,
      },
      termsVersion: input.acceptance.termsVersion,
    });
    remember(requestId, { id, ...input }, id);
    return next;
  },

  async listBookings(page = {}, options) {
    await arrive("listBookings", options?.signal);
    requireUser();
    return pageOf(readBookings(), page.page, page.pageSize);
  },

  async getBooking(id, options) {
    await arrive("getBooking", options?.signal);
    return bookingBy(id);
  },

  async previousContact() {
    await arrive("previousContact");
    return readBookings().find(({ contact }) => contact !== null)?.contact ?? null;
  },

  async cancelBooking(id, { requestId, ...input }) {
    await arrive("cancelBooking");
    const booking = bookingBy(id);
    if (replay(requestId, { cancel: id, ...input })) return booking;
    if (booking.status === "confirmed" && !booking.canCancel) fail(409, "cancel_window_closed");
    if (!booking.canCancel) fail(409, "booking_not_cancellable");
    const paid = booking.payment?.status === "succeeded";
    const next = save({
      ...booking,
      status: "cancelled",
      cancelledAt: isoOf(Date.now()),
      refundedMinor: paid ? booking.pricing.totalMinor : null,
      payment: booking.payment && { ...booking.payment, status: paid ? "refunded" : "cancelled" },
      changeNotice: booking.changeNotice && { ...booking.changeNotice, needsAnswer: false },
    });
    remember(requestId, { cancel: id, ...input }, id);
    return next;
  },

  async acceptChange(id, { requestId }) {
    await arrive("acceptChange");
    const booking = bookingBy(id);
    if (replay(requestId, { accept: id })) return booking;
    const notice = booking.changeNotice?.needsAnswer ? booking.changeNotice : fail(409, "no_pending_change");
    const next = save({ ...booking, changeNotice: { ...notice, needsAnswer: false } });
    remember(requestId, { accept: id }, id);
    return next;
  },

  async rescheduleBooking(id, { requestId, ...input }) {
    await arrive("rescheduleBooking");
    const booking = bookingBy(id);
    if (replay(requestId, { move: id, ...input })) return booking;
    if (booking.version !== input.version) fail(409, "version_conflict");
    if (!booking.canReschedule) fail(409, "cancel_window_closed");
    const now = Date.now();
    const pitch = pitchBy((item) => item.id === booking.pitch.id);
    const { date, slots } = wantedSlots(pitch, input.startsAt, booking.slots, now);
    const others = readBookings(now).filter((item) => item.id !== id);
    const occupancy = occupancyOf(pitch.id, others, now);
    if (slots.some((slot) => statusOf(pitch, date, slot, occupancy) !== "free")) fail(409, "slot_unavailable");
    const lines = slots.map(lineOf);
    const pricing = pricingOf(lines);
    if (pricing.totalMinor !== booking.pricing.totalMinor) fail(409, "price_differs");
    const first = slots[0] as PlainSlot;
    const next = save({
      ...booking,
      startsAt: first.startsAt,
      endsAt: (slots[slots.length - 1] as PlainSlot).endsAt,
      lines,
      pricing,
      cancelDeadlineAt: isoOf(Date.parse(first.startsAt) - pitch.policy.cancelUntilHoursBefore * 3_600_000),
    });
    remember(requestId, { move: id, ...input }, id);
    return next;
  },

  async payDemo(paymentId, { requestId, outcome }) {
    await arrive("payDemo");
    requireUser();
    const booking = readBookings().find((item) => item.payment?.id === paymentId) ?? fail(404, "not_found");
    const payment = booking.payment ?? fail(404, "not_found");
    const answer = (item: PitchBooking, declined: boolean): DemoPaymentResult => ({
      payment: item.payment ?? payment,
      declined,
      subject: { kind: "pitch", id: item.id, status: item.status },
    });
    const known = replay(requestId, { paymentId, outcome });
    if (known) return answer(booking, known.declined === true);
    if (booking.status === "expired") fail(409, "payment_expired");
    if (booking.status !== "pendingPayment" || payment.status !== "pending") fail(409, "payment_not_pending");

    const declined = outcome === "decline";
    const attempt = { ...payment, attempts: payment.attempts + 1 };
    const next = save(
      declined
        ? { ...booking, payment: attempt }
        : {
            ...booking,
            status: "confirmed",
            payment: { ...attempt, status: "succeeded" },
            paymentDueAt: null,
            confirmedAt: isoOf(Date.now()),
          },
    );
    remember(requestId, { paymentId, outcome }, booking.id, declined);
    return answer(next, declined);
  },

  calendarHref(booking, locale) {
    const { name, facility } = booking.pitch;
    const demo = { ar: "حجز تجريبي، ليس موعدًا حقيقيًا", en: "Demo booking, not a real appointment" }[locale];
    const text = {
      title: `${name[locale]} (${locale === "ar" ? "تجريبي" : "demo"})`,
      place: `${facility.name[locale]}, ${facility.address[locale]}`,
      note: `${demo}. ${booking.code}`,
    };
    return `data:text/calendar;charset=utf-8,${encodeURIComponent(bookingToIcs(booking, text))}`;
  },
};
