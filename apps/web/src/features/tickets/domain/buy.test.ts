import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import type { NewTicketOrder, TicketHold, TicketOrder } from "../api/types";
import { buy, type Deal } from "./buy";

const contact = { name: "Someone", phone: "+201234567890" };
const acceptance = { terms: true, termsVersion: "1" } as const;
const press = { outcome: "succeed", requestId: "press-0001" } as const;
const each = 42_000;

const lines = (seats: number[]) => seats.map((seat) => ({ seat, totalMinor: each }));
const holdOf = (seats: number[], over: Partial<TicketHold> = {}) =>
  ({
    matchId: "m1",
    seats: lines(seats),
    pricing: { totalMinor: seats.length * each },
    expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
    ...over,
  }) as TicketHold;
const orderOf = (seats: number[], totalMinor = seats.length * each, amountMinor = totalMinor) =>
  ({
    id: "o1",
    seats: lines(seats),
    pricing: { totalMinor },
    payment: { id: "p1", amountMinor },
  }) as TicketOrder;

const deal = (hold: TicketHold): Deal => ({ kind: "hold", hold, contact, acceptance });
const refusal = (code: string) => Promise.reject(new ApiError({ status: 409, code, message: "" }));

function server(create: (order: NewTicketOrder) => Promise<TicketOrder>, declined = false) {
  return {
    createOrder: vi.fn(create),
    payDemo: vi.fn(async (id: string) => ({ payment: { id }, declined }) as never),
  };
}

describe("pressing the pay button", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("tells the server the seats and the total on screen, then pays for that order", async () => {
    const api = server(async ({ seats }) => orderOf(seats));
    const onOrder = vi.fn();
    const result = await buy(api, deal(holdOf([9, 4])), press, onOrder);
    expect(api.createOrder.mock.calls[0]![0]).toMatchObject({ matchId: "m1", seats: [4, 9], totalMinor: 84_000, contact, acceptance });
    expect(api.payDemo).toHaveBeenCalledExactlyOnceWith("p1", press);
    expect(result).toMatchObject({ kind: "paid", order: { id: "o1" } });
    expect(onOrder).toHaveBeenCalledOnce();
  });

  it("says when the payment was declined", async () => {
    const api = server(async ({ seats }) => orderOf(seats), true);
    expect(await buy(api, deal(holdOf([4])), press, vi.fn())).toMatchObject({ kind: "declined" });
  });

  it("pays nothing when the basket was changed in another tab", async () => {
    const api = server(() => refusal("hold_changed"));
    const onOrder = vi.fn();
    expect(await buy(api, deal(holdOf([4, 9])), press, onOrder)).toEqual({ kind: "changed" });
    expect(api.payDemo).not.toHaveBeenCalled();
    expect(onOrder).not.toHaveBeenCalled();
  });

  it("tells a basket that was emptied elsewhere from one whose time ran out", async () => {
    const api = server(() => refusal("hold_not_found"));
    expect(await buy(api, deal(holdOf([4])), press, vi.fn())).toEqual({ kind: "changed" });
    const past = holdOf([4], { expiresAt: new Date(Date.now() - 1000).toISOString() });
    await expect(buy(api, deal(past), press, vi.fn())).rejects.toMatchObject({ code: "hold_not_found" });
    const late = server(() => refusal("hold_expired"));
    await expect(buy(late, deal(holdOf([4])), press, vi.fn())).rejects.toMatchObject({ code: "hold_expired" });
  });

  it.each([
    ["another total", orderOf([4, 9], 126_000)],
    ["another amount to pay", orderOf([4, 9], 84_000, 126_000)],
    ["one seat more", orderOf([4, 9, 10], 84_000)],
    ["another seat", orderOf([4, 10])],
  ])("does not pay for an order with %s", async (_, answer) => {
    const api = server(async () => answer);
    const onOrder = vi.fn();
    expect(await buy(api, deal(holdOf([4, 9])), press, onOrder)).toEqual({ kind: "changed" });
    expect(api.payDemo).not.toHaveBeenCalled();
    expect(onOrder).not.toHaveBeenCalled();
  });

  it("pays for an order that is waiting already without making another", async () => {
    const api = server(() => refusal("hold_not_found"));
    const order = orderOf([4, 9]);
    expect(await buy(api, { kind: "order", order }, press, vi.fn())).toEqual({ kind: "paid", order });
    expect(api.createOrder).not.toHaveBeenCalled();
  });

  it("repeats a request that got no answer, and asks anew for another basket", async () => {
    let lost = true;
    const api = server(async ({ seats }) => {
      if (lost) throw new ApiError({ status: 0, code: "network_error", message: "" });
      return orderOf(seats);
    });
    const hold = holdOf([4, 9]);
    await expect(buy(api, deal(hold), press, vi.fn())).rejects.toMatchObject({ code: "network_error" });
    lost = false;
    await buy(api, deal(hold), press, vi.fn());
    await buy(api, deal({ ...hold, pricing: { ...hold.pricing, totalMinor: 1 } }), press, vi.fn());
    const [first, again, other] = api.createOrder.mock.calls.map(([order]) => order.requestId);
    expect(again).toBe(first);
    expect(other).not.toBe(first);
  });
});
