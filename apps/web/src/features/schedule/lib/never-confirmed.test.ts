import { describe, expect, it, vi } from "vitest";
import { sampleBookings } from "../api/samples";
import type { ScheduleItem } from "../api/types";
import { fromPitchBooking, fromTicketOrder } from "../domain/derive";
import { settleCancelled } from "./never-confirmed";

const now = Date.parse("2026-12-23T12:20:00Z");
const { ticketOrders, pitchBookings } = sampleBookings(now);
const items = [
  ...ticketOrders.map((order) => fromTicketOrder(order, now)),
  ...pitchBookings.map((booking) => fromPitchBooking(booking, now)),
];
const cancelled = items.find((item) => item.code === "ML-SMPL-BBB6") as ScheduleItem;
const withId = (id: string): ScheduleItem => ({ ...cancelled, id });

describe("cancelled bookings", () => {
  it("that were never confirmed are holds that were not completed", async () => {
    expect(await settleCancelled([withId("given-up")], async () => null)).toEqual([
      { ...withId("given-up"), status: "expired" },
    ]);
  });

  it("that were confirmed stay cancelled", async () => {
    const item = withId("was-confirmed");
    expect(await settleCancelled([item], async () => "2026-12-22T10:00:00Z")).toEqual([item]);
  });

  it("are asked about once, and nothing else is", async () => {
    const ask = vi.fn(async () => null);
    await settleCancelled(items, ask);
    await settleCancelled(items, ask);
    expect(ask.mock.calls).toEqual([[cancelled]]);
  });

  it("stay as they are while there is no answer, and are asked about again", async () => {
    const item = withId("no-answer");
    const down = vi.fn(async () => Promise.reject(new Error("offline")));
    expect(await settleCancelled([item], down)).toEqual([item]);
    expect((await settleCancelled([item], async () => null))[0]?.status).toBe("expired");
  });
});
