import { decodeSeats } from "@maq3ad/seatmap/core";
import { beforeEach, describe, expect, it } from "vitest";
import { ApiError, mockClear, mockKeys, mockWrite, newRequestId } from "@/lib/api";
import { mockMatches as matches } from "@/features/matches/api/mock";
import type { MatchDetail } from "@/features/matches/api";
import { mockControls, mockTickets as api } from "./mock";
import type { Acceptance, Contact, TicketHold, TicketOrder } from "./types";

const minute = 60_000;
const hour = 60 * minute;
const contact: Contact = { name: "Someone", phone: "+201234567890" };
const acceptance: Acceptance = { terms: true, termsVersion: "1" };

let match: MatchDetail;
let free: number[];

async function freeSeats(matchId: string): Promise<number[]> {
  const seats = decodeSeats((await matches.getSeats(matchId, null))!.data.taken, match.seatCount);
  return [...seats.keys()].filter((seat) => seats[seat] === 0);
}

const refusal = async (call: Promise<unknown>) => {
  const error = await call.then(
    () => null,
    (reason: unknown) => reason,
  );
  if (!(error instanceof ApiError)) throw new Error(`Expected a refusal, got ${String(error)}`);
  return { status: error.status, code: error.code, params: error.params };
};

type Seen = { seats: number[]; totalMinor: number };
/** What the summary of the checkout shows. */
const seenOf = (deal: Pick<TicketHold, "seats" | "pricing">): Seen => ({
  seats: deal.seats.map((line) => line.seat),
  totalMinor: deal.pricing.totalMinor,
});
const orderSeen = (seen: Seen, requestId = newRequestId()) =>
  api.createOrder({ matchId: match.id, requestId, ...seen, contact, acceptance });
/** Orders the basket as it is. */
const order = async (requestId?: string) => {
  const hold = await api.getHold(match.id);
  return orderSeen(hold ? seenOf(hold) : { seats: [free[0]!], totalMinor: 1 }, requestId);
};
const pay = (made: TicketOrder, outcome: "succeed" | "decline" = "succeed", requestId = newRequestId()) =>
  api.payDemo(made.payment!.id, { outcome, requestId });

async function bought(seats = free.slice(0, 2)): Promise<TicketOrder> {
  await api.putHold(match.id, seats);
  const made = await order();
  await pay(made);
  return api.getOrder(made.id);
}

beforeEach(async () => {
  mockClear();
  mockControls.scenario({ latencyMs: 0 });
  mockWrite(mockKeys.user, { id: "guest" });
  match = await matches.getMatch("oasis-falcons-marsa-stars");
  free = await freeSeats(match.id);
});

describe("the season", () => {
  it("shows a match in every state", async () => {
    const { items } = await matches.listMatches({ pageSize: 100 });
    const states = new Set(items.map((item) => item.salesStatus));
    expect([...states].sort()).toEqual(["closed", "onSale", "scheduled", "soldOut"]);
    expect(items.map((item) => item.kickoffAt)).toEqual([...items.map((item) => item.kickoffAt)].sort());
    const past = await matches.listMatches({ from: "2000-01-01", status: "finished" });
    expect(past.items.map((item) => item.slug)).toEqual(["valley-lions-coast-cheetahs"]);
  });

  it("always has one match that is on sale but too close to cancel", async () => {
    const close = await matches.getMatch("harbour-waves-dune-tigers");
    expect(close.salesStatus).toBe("onSale");
    expect(Date.parse(close.cancelDeadlineAt)).toBeLessThan(Date.parse(close.serverTime));
  });

  it("counts seats the way the seat map does", async () => {
    const seats = decodeSeats((await matches.getSeats(match.id, null))!.data.taken, match.seatCount);
    const left = seats.reduce((sum, taken) => sum + (taken ? 0 : 1), 0);
    expect(match.seatsLeft).toBe(left);
    expect(match.categories.reduce((sum, category) => sum + category.seatsLeft, 0)).toBe(left);
    expect(match.fromTotalMinor).toBe(Math.min(...match.categories.map((category) => category.totalMinor)));
    const soldOut = await matches.getMatch("coast-cheetahs-oasis-falcons");
    expect([soldOut.salesStatus, soldOut.seatsLeft, soldOut.fromTotalMinor]).toEqual(["soldOut", null, null]);
  });

  it("filters by team, competition and date, and knows no other match", async () => {
    const [team] = await matches.listTeams();
    const theirs = await matches.listMatches({ teamId: team!.id });
    expect(theirs.items.length).toBeGreaterThan(2);
    expect(theirs.items.every((item) => [item.home.id, item.away.id].includes(team!.id))).toBe(true);
    const page = await matches.listMatches({ page: 2, pageSize: 5 });
    expect([page.items.length, page.page]).toEqual([5, 2]);
    expect(await refusal(matches.getMatch("nobody-nowhere"))).toMatchObject({ status: 404, code: "not_found" });
  });
});

describe("a match in the rebuilt stadium", () => {
  const slug = "plain-eagles-coast-cheetahs";

  it("is in no list, and has a layout of its own", async () => {
    const all = await matches.listMatches({ from: "2000-01-01", pageSize: 100 });
    expect(all.items.map((item) => item.slug)).not.toContain(slug);
    const rebuilt = await matches.getMatch(slug);
    expect(rebuilt.stadium).toEqual(match.stadium);
    expect(rebuilt.layoutVersion).not.toBe(match.layoutVersion);
    for (const { stadium, layoutVersion, seatCount } of [match, rebuilt]) {
      expect(await matches.getLayout(stadium.slug, layoutVersion)).toMatchObject({ version: layoutVersion, seatCount });
    }
    expect(await refusal(matches.getLayout(match.stadium.slug, "none"))).toMatchObject({ status: 404 });
  });

  it("sells no seat of a category without a price", async () => {
    const rebuilt = await matches.getMatch(slug);
    expect(rebuilt.categories.map(({ id }) => id)).toEqual([1, 3, 4]);
    const layout = await matches.getLayout(rebuilt.stadium.slug, rebuilt.layoutVersion);
    const taken = decodeSeats((await matches.getSeats(rebuilt.id, null))!.data.taken, rebuilt.seatCount);
    const closed = layout.blocks.find((block) => block.category === 2)!;
    expect(taken.subarray(closed.seatStart, closed.seatStart + closed.seatCount).every(Boolean)).toBe(true);
    expect(rebuilt.seatsLeft).toBe(taken.reduce((sum, seat) => sum + (seat ? 0 : 1), 0));
    expect(await refusal(api.putHold(rebuilt.id, [closed.seatStart]))).toMatchObject({ code: "seats_unavailable" });
  });
});

describe("holding seats", () => {
  it("needs a session", async () => {
    mockWrite(mockKeys.user, null);
    expect(await refusal(api.putHold(match.id, [free[0]!]))).toMatchObject({ status: 401, code: "unauthenticated" });
    expect((await matches.getSeats(match.id, null))!.data.mine).toEqual({ held: [], holdExpiresAt: null, booked: [] });
  });

  it("prices every seat and the whole, fee included", async () => {
    const hold = await api.putHold(match.id, [free[0]!, free.at(-1)!]);
    for (const line of hold.seats) {
      const category = match.categories.find((item) => item.id === line.categoryId)!;
      expect(line.totalMinor).toBe(category.totalMinor);
      expect(line.feeMinor).toBe(Math.round(line.priceMinor * 0.05));
    }
    expect(hold.pricing.totalMinor).toBe(hold.pricing.subtotalMinor + hold.pricing.feesMinor);
    expect(hold.cancellableAfterPayment).toBe(true);
  });

  it("keeps one deadline, however often the seats change", async () => {
    const first = await api.putHold(match.id, [free[0]!]);
    mockControls.advance(6 * minute);
    const second = await api.putHold(match.id, [free[0]!, free[1]!]);
    expect(second.expiresAt).toBe(first.expiresAt);
    expect((await api.getHold(match.id))!.expiresAt).toBe(first.expiresAt);
    mockControls.advance(5 * minute);
    expect(await api.getHold(match.id)).toBeNull();
    const { data } = (await matches.getSeats(match.id, null))!;
    expect(data.mine.held).toEqual([]);
    expect(decodeSeats(data.taken, match.seatCount)[free[0]!]).toBe(0);
  });

  it("is all or nothing when somebody was faster", async () => {
    await api.putHold(match.id, [free[0]!]);
    mockControls.scenario({ latencyMs: 0, takeNextHold: 1 });
    expect(await refusal(api.putHold(match.id, free.slice(0, 3)))).toEqual({
      status: 409,
      code: "seats_unavailable",
      params: { seats: [free[1]] },
    });
    expect((await api.getHold(match.id))!.seats.map((line) => line.seat)).toEqual([free[0]]);
    expect((await freeSeats(match.id)).includes(free[1]!)).toBe(false);
  });

  it("counts seats bought before towards the limit", async () => {
    await bought(free.slice(0, 4));
    expect(await refusal(api.putHold(match.id, free.slice(4, 7)))).toEqual({
      status: 422,
      code: "too_many_seats",
      params: { max: 6, owned: 4 },
    });
    expect((await api.putHold(match.id, free.slice(4, 6))).seats).toHaveLength(2);
  });

  it("refuses matches that are not on sale and seats that do not exist", async () => {
    const codeFor = async (slug: string) => (await refusal(api.putHold((await matches.getMatch(slug)).id, [1]))).code;
    expect(await codeFor("oasis-falcons-valley-lions")).toBe("sales_not_open");
    expect(await codeFor("valley-lions-dune-tigers")).toBe("sales_closed");
    expect(await codeFor("coast-cheetahs-oasis-falcons")).toBe("seats_unavailable");
    expect((await refusal(api.putHold(match.id, [match.seatCount]))).code).toBe("invalid_seat");
  });

  it("answers an unchanged map with nothing", async () => {
    const first = (await matches.getSeats(match.id, null))!;
    expect(await matches.getSeats(match.id, first.etag)).toBeNull();
    mockControls.take(match.slug, [free[3]!]);
    const second = (await matches.getSeats(match.id, first.etag))!;
    expect(second.data.revision).toBeGreaterThan(first.data.revision);
    expect(decodeSeats(second.data.taken, match.seatCount)[free[3]!]).toBe(1);
  });
});

describe("orders", () => {
  it("cost what the hold and the tickets say", async () => {
    const hold = await api.putHold(match.id, free.slice(0, 3));
    const made = await order();
    expect(made.status).toBe("pendingPayment");
    expect(made.pricing).toEqual(hold.pricing);
    expect(made.payment!.amountMinor).toBe(hold.pricing.totalMinor);
    expect(await api.getHold(match.id)).toBeNull();
    const result = await pay(made);
    expect(result).toMatchObject({ declined: false, subject: { kind: "tickets", id: made.id, status: "confirmed" } });
    const paid = await api.getOrder(made.id);
    expect(paid.tickets).toHaveLength(3);
    expect(paid.tickets.reduce((sum, ticket) => sum + ticket.seat.totalMinor, 0)).toBe(hold.pricing.totalMinor);
    expect(paid.code).toMatch(/^MQ-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(paid.tickets[0]!.code).toMatch(/^TK-/);
  });

  it("are not made twice by the same request", async () => {
    const seen = seenOf(await api.putHold(match.id, [free[0]!]));
    const requestId = newRequestId();
    const [first, second] = [await orderSeen(seen, requestId), await orderSeen(seen, requestId)];
    expect(second.id).toBe(first.id);
    expect((await api.listOrders()).total).toBe(1);
    const other = await matches.getMatch("harbour-waves-dune-tigers");
    const reused = api.createOrder({ matchId: other.id, requestId, ...seen, contact, acceptance });
    expect((await refusal(reused)).code).toBe("request_mismatch");
  });

  it("are for the seats and the total that were on screen, or not made", async () => {
    const seen = seenOf(await api.putHold(match.id, free.slice(0, 3)));
    mockControls.basket(match.slug, (seats) => seats.slice(0, 2));
    const now = seenOf((await api.getHold(match.id))!);
    expect(now.seats).toEqual(free.slice(0, 2));
    expect(await refusal(orderSeen(seen))).toEqual({ status: 409, code: "hold_changed", params: now });
    expect((await refusal(orderSeen({ ...now, totalMinor: seen.totalMinor }))).code).toBe("hold_changed");
    expect((await api.listOrders()).total).toBe(0);
    expect((await orderSeen({ ...now, seats: now.seats.toReversed() })).pricing.totalMinor).toBe(now.totalMinor);

    await api.putHold(match.id, free.slice(4, 5));
    mockControls.basket(match.slug, () => []);
    expect((await refusal(orderSeen(now))).code).toBe("hold_not_found");
  });

  it.each(["ar", "en"] as const)("have a calendar file in the language of the page: %s", async (locale) => {
    const made = await bought();
    const file = decodeURIComponent((await api.calendarHref(made.id, locale)).split(",").slice(1).join(","));
    const text = file.replaceAll("\r\n ", "");
    expect(text).toContain(`${made.match.home.name[locale]} ${locale === "ar" ? "×" : "v"} ${made.match.away.name[locale]}`);
    expect(text).toMatch(new RegExp(`^URL:.*/${locale}/bookings/tickets/${made.id}\r$`, "m"));
  });

  it("need a live hold", async () => {
    expect((await refusal(order())).code).toBe("hold_not_found");
    await api.putHold(match.id, [free[0]!]);
    mockControls.advance(11 * minute);
    expect((await refusal(order())).code).toBe("hold_expired");
  });

  it("can be paid after a declined attempt, until the deadline", async () => {
    await api.putHold(match.id, [free[0]!]);
    const made = await order();
    expect(await pay(made, "decline")).toMatchObject({ declined: true, payment: { status: "pending", attempts: 1 } });
    expect(await pay(made)).toMatchObject({ declined: false, payment: { status: "succeeded", attempts: 2 } });
    expect((await refusal(pay(made))).code).toBe("payment_not_pending");
  });

  it("run out, and give the seats back", async () => {
    await api.putHold(match.id, [free[0]!]);
    const made = await order();
    const before = (await matches.getSeats(match.id, null))!;
    mockControls.advance(5 * minute + 1000);
    expect((await api.getOrder(made.id)).status).toBe("expired");
    expect((await refusal(pay(made))).code).toBe("payment_expired");
    const after = (await matches.getSeats(match.id, before.etag))!;
    expect(decodeSeats(after.data.taken, match.seatCount)[free[0]!]).toBe(0);
  });

  it("belong to their customer", async () => {
    const made = await bought();
    mockWrite(mockKeys.user, null);
    expect((await refusal(api.getOrder(made.id))).status).toBe(401);
    mockWrite(mockKeys.user, { id: "guest" });
    expect((await refusal(api.getOrder("somebody-elses"))).status).toBe(404);
  });

  it("hold no real contact details in demo mode", async () => {
    const made = await bought();
    expect(JSON.stringify(made)).not.toContain(contact.phone);
  });

  it("ask for the terms of today and for a transfer consent when it is needed", async () => {
    await api.putHold(match.id, [free[0]!]);
    mockWrite("session-config", { legal: { termsVersion: "2" } });
    expect(await refusal(order())).toMatchObject({ code: "terms_outdated", params: { current: "2" } });
    mockWrite("session-config", { legal: { transferConsentRequired: true } });
    expect((await refusal(order())).code).toBe("transfer_consent_required");
  });
});

describe("cancelling and changes", () => {
  it("gives back the whole total and frees the seats", async () => {
    const made = await bought();
    expect([made.canCancel, made.refundableMinor]).toEqual([true, made.pricing.totalMinor]);
    const requestId = newRequestId();
    const after = await api.cancelOrder(made.id, { requestId });
    expect(after).toMatchObject({
      status: "cancelled",
      refundedMinor: made.pricing.totalMinor,
      payment: { status: "refunded" },
      canCancel: false,
    });
    expect(after.tickets.every((ticket) => ticket.status === "cancelled")).toBe(true);
    expect((await api.cancelOrder(made.id, { requestId })).version).toBe(after.version);
    expect((await refusal(api.cancelOrder(made.id, { requestId: newRequestId() }))).code).toBe("order_not_cancellable");
    expect((await freeSeats(match.id)).includes(free[0]!)).toBe(true);
  });

  it("is refused once the window has closed", async () => {
    const made = await bought();
    mockControls.advance(Date.parse(made.cancelDeadlineAt) - Date.parse(made.serverTime) + minute);
    expect(await api.getOrder(made.id)).toMatchObject({ canCancel: false, refundableMinor: 0 });
    expect((await refusal(api.cancelOrder(made.id, { requestId: newRequestId() }))).code).toBe("cancel_window_closed");
  });

  it("opens again when staff move the match, until the customer accepts", async () => {
    const made = await bought();
    const soon = new Date(Date.now() + 30 * hour).toISOString();
    mockControls.reschedule(match.slug, soon, "reason");
    const moved = await api.getOrder(made.id);
    expect(moved).toMatchObject({
      canCancel: true,
      refundableMinor: made.pricing.totalMinor,
      match: { kickoffAt: soon },
      changeNotice: { kind: "matchRescheduled", previousStartsAt: made.match.kickoffAt, needsAnswer: true },
    });
    const { version } = moved;
    // Staff moved it once more while the visitor was reading: that change was not seen yet.
    expect((await refusal(api.acceptChange(made.id, { requestId: newRequestId(), version: version - 1 }))).code).toBe(
      "version_conflict",
    );
    const accepted = await api.acceptChange(made.id, { requestId: newRequestId(), version });
    expect([accepted.changeNotice!.needsAnswer, accepted.canCancel]).toEqual([false, false]);
    expect((await refusal(api.acceptChange(made.id, { requestId: newRequestId(), version }))).code).toBe("no_pending_change");
  });

  it("refunds everybody when the match is called off", async () => {
    const made = await bought();
    mockControls.cancelMatch(match.slug, "reason");
    expect(await api.getOrder(made.id)).toMatchObject({
      status: "cancelled",
      refundedMinor: made.pricing.totalMinor,
      match: { salesStatus: "cancelled" },
      changeNotice: { kind: "matchCancelled", needsAnswer: false },
    });
  });
});

describe("a lost connection", () => {
  it("fails once and can be tried again", async () => {
    mockControls.scenario({ latencyMs: 0, dropNext: ["putHold"] });
    expect((await refusal(api.putHold(match.id, [free[0]!]))).code).toBe("network_error");
    expect((await api.putHold(match.id, [free[0]!])).seats).toHaveLength(1);
  });
});
