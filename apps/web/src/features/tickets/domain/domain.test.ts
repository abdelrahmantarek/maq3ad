import { beforeEach, describe, expect, it, vi } from "vitest";
import ar from "@/i18n/ar/tickets";
import arCommon from "@/i18n/ar/common";
import { ApiError } from "@/lib/api";
import type { TicketHold, TicketOrder } from "../api/types";
import { findCheckout } from "./checkout";
import { ticketErrorText, worded } from "./errors";
import { forgetRequest, requestIdFor } from "./intent";
import { neverConfirmed } from "./order";
import { blockText, lostSeats, seatText } from "./seats";

const now = "2027-01-10T12:00:00Z";
const refusal = (status: number, code: string, message = "") => new ApiError({ status, code, message });

const order = (over: Partial<TicketOrder>): TicketOrder =>
  ({
    id: "o1",
    status: "pendingPayment",
    match: { id: "m1" },
    createdAt: "2027-01-10T11:50:00Z",
    confirmedAt: null,
    serverTime: now,
    ...over,
  }) as TicketOrder;

function server({ hold = null, orders = [] }: { hold?: TicketHold | null; orders?: TicketOrder[] }) {
  return {
    getHold: vi.fn(async () => hold),
    getOrder: vi.fn(async (id: string) => orders.find((item) => item.id === id) ?? Promise.reject(refusal(404, "not_found"))),
    listOrders: vi.fn(async () => ({ items: orders, total: orders.length, page: 1, pageSize: 20 })),
  };
}

describe("an order that was never confirmed", () => {
  const ended = (over: Partial<TicketOrder>) => neverConfirmed(order({ status: "cancelled", changeNotice: null, ...over }));
  const notice = (kind: NonNullable<TicketOrder["changeNotice"]>["kind"]) =>
    ({ changeNotice: { kind, reason: "", at: now, previousStartsAt: null, needsAnswer: false } }) satisfies Partial<TicketOrder>;

  it("ran out of time, or was given up, also after its match had moved", () => {
    expect(ended({ status: "expired" })).toBe(true);
    expect(ended({})).toBe(true);
    expect(ended(notice("matchRescheduled"))).toBe(true);
  });

  it("is neither one that was confirmed first, nor one that staff ended, nor one that waits", () => {
    expect(ended({ confirmedAt: now })).toBe(false);
    expect(ended(notice("cancelledByStaff"))).toBe(false);
    expect(ended(notice("matchCancelled"))).toBe(false);
    expect(ended({ status: "pendingPayment" })).toBe(false);
  });
});

describe("where a checkout stands", () => {
  const known = async () => true;
  const hold = { matchId: "m1" } as TicketHold;

  it("is the kept seats, even with an older booking of the same match", async () => {
    const api = server({ hold, orders: [order({ status: "confirmed", confirmedAt: now })] });
    expect(await findCheckout(api, "m1", null, known)).toEqual({ kind: "hold", hold });
    expect(api.listOrders).not.toHaveBeenCalled();
  });

  it("is the newest unpaid order of this match when no seats are kept", async () => {
    const orders = [
      order({ id: "old", createdAt: "2027-01-10T10:00:00Z", status: "expired" }),
      order({ id: "new" }),
      order({ id: "other", match: { id: "m2" } as TicketOrder["match"], createdAt: now }),
    ];
    expect(await findCheckout(server({ orders }), "m1", null, known)).toMatchObject({ kind: "order", order: { id: "new" } });
  });

  it("leads to a booking paid a moment ago, not to one from last week", async () => {
    const paid = (confirmedAt: string) => server({ orders: [order({ status: "confirmed", confirmedAt })] });
    expect(await findCheckout(paid("2027-01-10T11:58:00Z"), "m1", null, known)).toMatchObject({ kind: "settled" });
    expect(await findCheckout(paid("2027-01-03T12:00:00Z"), "m1", null, known)).toEqual({ kind: "none" });
  });

  it("follows the order in the address", async () => {
    const api = server({ hold, orders: [order({}), order({ id: "o2", status: "expired" })] });
    expect(await findCheckout(api, "m1", "o1", known)).toMatchObject({ kind: "order" });
    expect(await findCheckout(api, "m1", "o2", known)).toMatchObject({ kind: "settled" });
    await expect(findCheckout(api, "m1", "o3", known)).rejects.toMatchObject({ code: "not_found" });
  });

  it("is empty for somebody nobody knows, without a request that would be refused", async () => {
    const api = server({ hold });
    expect(await findCheckout(api, "m1", null, async () => false)).toEqual({ kind: "none" });
    expect(api.getHold).not.toHaveBeenCalled();
  });

  it("is empty once the session has ended, and an error stays an error", async () => {
    const api = server({});
    api.getHold.mockRejectedValueOnce(refusal(401, "unauthorized"));
    expect(await findCheckout(api, "m1", null, known)).toEqual({ kind: "none" });
    api.getHold.mockRejectedValueOnce(refusal(503, "unavailable"));
    await expect(findCheckout(api, "m1", null, known)).rejects.toMatchObject({ status: 503 });
  });
});

describe("the id of an order request", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
      dump: () => [...store.values()].join(),
    });
  });

  it("stays the same for the same wish and changes with it", async () => {
    const first = await requestIdFor(["m1", "12:00", [4, 5], { phone: "+201234567890" }]);
    expect(await requestIdFor(["m1", "12:00", [4, 5], { phone: "+201234567890" }])).toBe(first);
    expect(await requestIdFor(["m1", "12:00", [4], { phone: "+201234567890" }])).not.toBe(first);
  });

  it("is new once the order exists, and never stores the contact", async () => {
    const first = await requestIdFor(["m1", { phone: "+201234567890" }]);
    expect((sessionStorage as unknown as { dump(): string }).dump()).not.toContain("1234567890");
    forgetRequest();
    expect(await requestIdFor(["m1", { phone: "+201234567890" }])).not.toBe(first);
  });

  it("works where storage is blocked", async () => {
    vi.stubGlobal("sessionStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    expect(await requestIdFor(["m1"])).toMatch(/^[\w-]{8,}$/);
  });
});

describe("words", () => {
  it("say why, from the code, and fall back to what the server says", () => {
    const text = (error: unknown) => ticketErrorText(error, ar.errors, arCommon.errors);
    expect(text(refusal(409, "seats_unavailable"))).toBe(ar.errors.seatsUnavailable);
    expect(text(refusal(422, "something_new", "رسالة الخادم"))).toBe("رسالة الخادم");
    expect(text(new TypeError("x is undefined"))).toBe(arCommon.errors.unexpected);
  });

  it("travel with the error, except when there was no answer", () => {
    expect(worded(refusal(409, "sales_closed"), "closed")).toMatchObject({ code: "sales_closed", message: "closed" });
    const lost = refusal(0, "network_error");
    expect(worded(lost, "closed")).toBe(lost);
  });

  it("names the ticked seats somebody else took, not the others and not one's own", () => {
    const status = [0, 1, 1, 2, 0];
    expect(lostSeats([0, 1, 3], [1, 2, 3], status)).toEqual([1]);
    expect(lostSeats([0, 4], [1, 2], status)).toEqual([]);
  });

  it("name a seat in the digits of the language", () => {
    const seat = { block: "1107", row: 3, number: 12 };
    expect(seatText(ar.seatLine, seat, "ar")).toBe("بلوك 1107، صف 3، مقعد 12");
    expect(blockText("1107", "en")).toBe("1107");
    expect(blockText("A3", "ar")).toBe("A3");
  });
});
