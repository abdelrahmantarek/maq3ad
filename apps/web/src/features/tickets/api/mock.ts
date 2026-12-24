import { mockKeys, mockRead, mockWrite } from "@/lib/api";
import { pretendQr } from "@/lib/api/mock-qr";
import { sampleContact } from "@/lib/legal";
import { localePath } from "@/lib/routes";
import { fixtures, policy } from "@/features/matches/api/mock-catalogue";
import {
  advanceClock,
  arrive,
  changeMatch,
  fail,
  fixtureBy,
  holdOf,
  isTaken,
  loadLayout,
  mockNow,
  ownedSeats,
  pricesOf,
  requireUser,
  scenario,
  setScenario,
  storedHold,
  summaryOf,
  takeSeats,
  timesOf,
  touch,
  writeHold,
  type MatchScenario,
} from "@/features/matches/api/mock-world";
import type { StadiumLayout } from "@/features/matches/api";
import { placeOf } from "@/features/matches/domain/stadium";
import { isoOf } from "@/features/matches/domain/zoned";
import { toIcs } from "../domain/ics";
import type { Pricing, SeatLine, TicketHold, TicketOrder, TicketsApi } from "./types";

/** What a real server reads from Accept-Language. */
const pageLang = () => (globalThis.document?.documentElement.lang === "en" ? "en" : "ar");

/**
 * The contract's rules, played by the browser: one deadline per hold that really passes,
 * all-or-nothing holds, idempotent writes, the cancellation window. Orders are kept under
 * `mockKeys.ticketOrders` in the contract's own shape, where other features read them.
 */

/** requestId -> what it did, so that repeating a call repeats its answer. */
const requestsKey = "ticket-requests";
type RequestLog = Record<string, { payload: string; id: string; declined?: boolean }>;

const minute = 60_000;
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function code(prefix: string): string {
  const letters = crypto.getRandomValues(new Uint8Array(8));
  const text = [...letters].map((n) => alphabet[n % alphabet.length]).join("");
  return `${prefix}-${text.slice(0, 4)}-${text.slice(4)}`;
}

// -------------------------------------------------------------------- lines

function lineOf(layout: StadiumLayout, matchId: string, seat: number): SeatLine {
  const place = placeOf(layout, seat) ?? fail(400, "invalid_seat");
  const categoryId = place.block.category;
  return {
    seat,
    block: place.block.label,
    row: place.row,
    number: place.number,
    categoryId,
    ...pricesOf(
      fixtureBy((item) => item.id === matchId),
      categoryId,
    ),
  };
}

function pricingOf(seats: SeatLine[]): Pricing {
  const sum = (pick: (line: SeatLine) => number) => seats.reduce((total, line) => total + pick(line), 0);
  return {
    subtotalMinor: sum((line) => line.priceMinor),
    feesMinor: sum((line) => line.feeMinor),
    totalMinor: sum((line) => line.totalMinor),
    currency: "SAR",
  };
}

async function describeHold(matchId: string): Promise<TicketHold | null> {
  const hold = holdOf(matchId);
  if (!hold) return null;
  const item = fixtureBy((match) => match.id === matchId);
  const layout = await loadLayout(item);
  const seats = hold.seats.map((seat) => lineOf(layout, matchId, seat));
  const { cancelDeadlineAt } = timesOf(item);
  return {
    matchId,
    seats,
    expiresAt: hold.expiresAt,
    pricing: pricingOf(seats),
    cancelDeadlineAt,
    cancellableAfterPayment: Date.parse(cancelDeadlineAt) > mockNow(),
    serverTime: isoOf(mockNow()),
  };
}

const ascending = (seats: number[]) => [...seats].sort((a, b) => a - b);

// ------------------------------------------------------------------- orders

/** What time alone changes, and the fields the server works out on every read. */
function settle(order: TicketOrder): TicketOrder {
  const now = mockNow();
  let next = order;
  if (order.status === "pendingPayment" && Date.parse(order.paymentDueAt ?? "") <= now) {
    next = {
      ...order,
      status: "expired",
      paymentDueAt: null,
      payment: order.payment && { ...order.payment, status: "cancelled" },
      version: order.version + 1,
    };
  }
  const inWindow = Date.parse(next.cancelDeadlineAt) > now;
  const canCancel =
    next.status === "pendingPayment" ||
    (next.status === "confirmed" && (inWindow || next.changeNotice?.needsAnswer === true));
  return {
    ...next,
    canCancel,
    refundableMinor: canCancel && next.payment?.status === "succeeded" ? next.pricing.totalMinor : 0,
    serverTime: isoOf(now),
  };
}

function readOrders(): TicketOrder[] {
  const stored = mockRead<TicketOrder[]>(mockKeys.ticketOrders, []);
  if (!Array.isArray(stored)) return [];
  return stored.filter((order) => order?.id && order.match && order.pricing).map(settle);
}

function save(order: TicketOrder): TicketOrder {
  const next = settle({ ...order, version: order.version + 1 });
  mockWrite(mockKeys.ticketOrders, [next, ...readOrders().filter((item) => item.id !== next.id)]);
  touch(next.match.id);
  return next;
}

/** With the match as it is now: its date may have moved since the order was made. */
async function withMatch(order: TicketOrder): Promise<TicketOrder> {
  const item = fixtures.find((match) => match.id === order.match.id);
  return item ? { ...order, match: summaryOf(await loadLayout(item), item) } : order;
}

function orderBy(id: string): TicketOrder {
  requireUser();
  return readOrders().find((order) => order.id === id) ?? fail(404, "not_found");
}

const requests = () => mockRead<RequestLog>(requestsKey, {});

/** The first answer to a `requestId`, or null the first time it is seen. */
function repeated(requestId: string, payload: string): RequestLog[string] | null {
  const known = requests()[requestId];
  if (!known) return null;
  if (known.payload !== payload) fail(409, "request_mismatch");
  return known;
}

const remember = (requestId: string, entry: RequestLog[string]) =>
  mockWrite(requestsKey, { ...requests(), [requestId]: entry });

type SessionConfig = { demo?: boolean; legal?: { termsVersion?: string; transferConsentRequired?: boolean } };

export const mockTickets: TicketsApi = {
  async getHold(matchId, signal) {
    await arrive("getHold", signal);
    requireUser();
    return describeHold(matchId);
  },

  async putHold(matchId, seats) {
    await arrive("putHold");
    requireUser();
    const item = fixtureBy((match) => match.id === matchId);
    const layout = await loadLayout(item);
    const { salesStatus } = summaryOf(layout, item);
    if (salesStatus === "scheduled") fail(409, "sales_not_open");
    if (salesStatus !== "onSale" && salesStatus !== "soldOut") fail(409, "sales_closed");
    if (seats.length === 0 || new Set(seats).size !== seats.length || seats.some((seat) => !placeOf(layout, seat))) {
      fail(400, "invalid_seat");
    }
    const owned = ownedSeats(matchId);
    const max = policy.maxSeatsPerCustomer;
    if (owned.length + seats.length > max) fail(422, "too_many_seats", { max, owned: owned.length });

    const before = holdOf(matchId);
    const plan = scenario();
    if (plan.takeNextHold) {
      setScenario({ ...plan, takeNextHold: undefined });
      takeSeats(matchId, seats.filter((seat) => !before?.seats.includes(seat)).slice(0, plan.takeNextHold));
    }
    const taken = isTaken(layout, item);
    const clash = seats.filter((seat) => taken(seat) || owned.includes(seat));
    if (clash.length > 0) fail(409, "seats_unavailable", { seats: clash });

    writeHold(matchId, {
      seats: [...seats],
      expiresAt: before?.expiresAt ?? isoOf(mockNow() + policy.holdMinutes * minute),
    });
    return (await describeHold(matchId)) ?? fail(409, "hold_expired");
  },

  async deleteHold(matchId) {
    await arrive("deleteHold");
    requireUser();
    writeHold(matchId, null);
  },

  async createOrder({ matchId, requestId, seats, totalMinor, contact, acceptance }) {
    await arrive("createOrder");
    requireUser();
    const wanted = ascending(seats);
    const payload = JSON.stringify(["create", matchId, wanted, totalMinor]);
    const first = repeated(requestId, payload);
    if (first) return withMatch(orderBy(first.id));

    const config = mockRead<SessionConfig>("session-config", {});
    const current = config.legal?.termsVersion;
    if (current && acceptance.termsVersion !== current) fail(409, "terms_outdated", { current });
    if (config.legal?.transferConsentRequired && !acceptance.dataTransfer) fail(422, "transfer_consent_required");

    const stored = storedHold(matchId);
    const hold = (await describeHold(matchId)) ?? fail(409, stored ? "hold_expired" : "hold_not_found");
    const held = ascending(hold.seats.map((line) => line.seat));
    if (String(held) !== String(wanted) || hold.pricing.totalMinor !== totalMinor) {
      fail(409, "hold_changed", { seats: held, totalMinor: hold.pricing.totalMinor });
    }
    const item = fixtureBy((match) => match.id === matchId);
    const now = mockNow();
    const demo = config.demo ?? true;
    const order: TicketOrder = {
      id: crypto.randomUUID(),
      code: code("MQ"),
      status: "pendingPayment",
      match: summaryOf(await loadLayout(item), item),
      seats: hold.seats,
      pricing: hold.pricing,
      contact: demo ? sampleContact[pageLang()] : contact,
      payment: {
        id: crypto.randomUUID(),
        provider: "demo",
        status: "pending",
        amountMinor: hold.pricing.totalMinor,
        currency: "SAR",
        attempts: 0,
      },
      paymentDueAt: isoOf(now + policy.paymentMinutes * minute),
      tickets: [],
      cancelDeadlineAt: hold.cancelDeadlineAt,
      canCancel: true,
      refundableMinor: 0,
      refundedMinor: null,
      changeNotice: null,
      termsVersion: acceptance.termsVersion,
      createdAt: isoOf(now),
      confirmedAt: null,
      cancelledAt: null,
      version: 0,
      serverTime: isoOf(now),
    };
    writeHold(matchId, null);
    remember(requestId, { payload, id: order.id });
    return save(order);
  },

  async listOrders(page = 1, pageSize = 20) {
    await arrive("listOrders");
    requireUser();
    const orders = readOrders();
    const items = await Promise.all(orders.slice((page - 1) * pageSize, page * pageSize).map(withMatch));
    return { items, total: orders.length, page, pageSize };
  },

  async getOrder(id, signal) {
    await arrive("getOrder", signal);
    return withMatch(orderBy(id));
  },

  async cancelOrder(id, { requestId }) {
    await arrive("cancelOrder");
    const order = orderBy(id);
    if (repeated(requestId, `cancel ${id}`)) return withMatch(order);
    if (order.status !== "confirmed" && order.status !== "pendingPayment") fail(409, "order_not_cancellable");
    if (!order.canCancel) fail(409, "cancel_window_closed");
    remember(requestId, { payload: `cancel ${id}`, id });
    return withMatch(save(cancelled(order)));
  },

  async acceptChange(id, { requestId, version }) {
    await arrive("acceptChange");
    const order = orderBy(id);
    if (repeated(requestId, `accept ${id}`)) return withMatch(order);
    if (!order.changeNotice?.needsAnswer) fail(409, "no_pending_change");
    if (order.version !== version) fail(409, "version_conflict");
    remember(requestId, { payload: `accept ${id}`, id });
    return withMatch(save({ ...order, changeNotice: { ...order.changeNotice!, needsAnswer: false } }));
  },

  async payDemo(paymentId, { outcome, requestId }) {
    await arrive("payDemo");
    requireUser();
    const order = readOrders().find((item) => item.payment?.id === paymentId) ?? fail(404, "not_found");
    const answer = (paid: TicketOrder, declined: boolean) => ({
      payment: paid.payment!,
      declined,
      subject: { kind: "tickets" as const, id: paid.id, status: paid.status },
    });
    const first = repeated(requestId, `${outcome} ${paymentId}`);
    if (first) return answer(order, first.declined ?? false);
    if (order.status === "expired") fail(409, "payment_expired");
    if (order.payment?.status !== "pending") fail(409, "payment_not_pending");

    const declined = outcome === "decline";
    const payment = { ...order.payment!, attempts: order.payment!.attempts + 1 };
    remember(requestId, { payload: `${outcome} ${paymentId}`, id: order.id, declined });
    if (declined) return answer(save({ ...order, payment }), true);
    return answer(
      save({
        ...order,
        status: "confirmed",
        payment: { ...payment, status: "succeeded" },
        paymentDueAt: null,
        confirmedAt: isoOf(mockNow()),
        tickets: order.seats.map((seat) => ({
          id: crypto.randomUUID(),
          code: code("TK"),
          seat,
          status: "valid",
          usedAt: null,
        })),
      }),
      false,
    );
  },

  async qrSrc(ticketId) {
    return pretendQr(ticketId);
  },

  async calendarHref(orderId, lang) {
    const order = await withMatch(orderBy(orderId));
    const { match } = order;
    const file = toIcs({
      uid: `match-${order.id}@maq3ad.test`,
      sequence: order.version,
      stampedAt: order.serverTime,
      startsAt: match.kickoffAt,
      endsAt: isoOf(Date.parse(match.kickoffAt) + 120 * minute),
      title: `${match.home.name[lang]} ${lang === "ar" ? "×" : "v"} ${match.away.name[lang]}`,
      place: `${match.stadium.name[lang]}, ${match.stadium.city[lang]}`,
      note: lang === "ar" ? `رقم الحجز ${order.code}` : `Booking number ${order.code}`,
      url: `${globalThis.location?.origin ?? ""}${localePath(lang, `/bookings/tickets/${order.id}`)}`,
    });
    return `data:text/calendar;charset=utf-8,${encodeURIComponent(file)}`;
  },
};

function cancelled(order: TicketOrder): TicketOrder {
  const paid = order.payment?.status === "succeeded";
  return {
    ...order,
    status: "cancelled",
    paymentDueAt: null,
    payment: order.payment && { ...order.payment, status: paid ? "refunded" : "cancelled" },
    refundedMinor: paid ? order.pricing.totalMinor : null,
    tickets: order.tickets.map((ticket) => ({ ...ticket, status: "cancelled" })),
    changeNotice: order.changeNotice && { ...order.changeNotice, needsAnswer: false },
    cancelledAt: isoOf(mockNow()),
  };
}

// ------------------------------------------------------------------ controls

/** What time, other customers and staff would do; for tests and for trying things out by hand. */
export const mockControls = {
  /** Moves the pretend server's clock ahead. */
  advance: advanceClock,
  /** Sets what the next calls run into. */
  scenario: (next: MatchScenario) => setScenario(next),
  /** Other customers take seats of a match. */
  take(slug: string, seats: number[]) {
    takeSeats(fixtureBy((item) => item.slug === slug).id, seats);
  },
  /** The visitor changes the kept seats in another tab or on another device; none at all empties the basket. */
  basket(slug: string, change: (seats: number[]) => number[]) {
    const { id } = fixtureBy((item) => item.slug === slug);
    const hold = holdOf(id);
    const seats = change(hold?.seats ?? []);
    const expiresAt = hold?.expiresAt ?? isoOf(mockNow() + policy.holdMinutes * minute);
    writeHold(id, seats.length > 0 ? { seats, expiresAt } : null);
  },
  /** Staff move a match: every confirmed order has to be answered. */
  reschedule(slug: string, kickoffAt: string, reason: string) {
    const item = fixtureBy((match) => match.slug === slug);
    const previousStartsAt = timesOf(item).kickoffAt;
    changeMatch(item.id, { kickoffAt });
    for (const order of confirmedOf(item.id)) {
      save({
        ...order,
        match: { ...order.match, kickoffAt },
        cancelDeadlineAt: timesOf(item).cancelDeadlineAt,
        changeNotice: { kind: "matchRescheduled", reason, at: isoOf(mockNow()), previousStartsAt, needsAnswer: true },
      });
    }
  },
  /** Staff call a match off: every confirmed order is refunded. */
  cancelMatch(slug: string, reason: string) {
    const item = fixtureBy((match) => match.slug === slug);
    changeMatch(item.id, { cancelled: true });
    for (const order of confirmedOf(item.id)) {
      save({
        ...cancelled(order),
        match: { ...order.match, salesStatus: "cancelled" },
        changeNotice: { kind: "matchCancelled", reason, at: isoOf(mockNow()), previousStartsAt: null, needsAnswer: false },
      });
    }
  },
};

const confirmedOf = (matchId: string) =>
  readOrders().filter((order) => order.match.id === matchId && order.status === "confirmed");

if (typeof window !== "undefined") Object.assign(window, { maq3adMock: mockControls });
