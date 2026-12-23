import { describe, expect, it } from "vitest";
import type { Slot, SlotStatus } from "../api/types";
import { isBookable, longestRun, mergeSlots, selectedSlots, selectionTotal, tapSlot, type Selection } from "./selection";

const at = (hour: number) => new Date(Date.UTC(2027, 0, 20, hour)).toISOString();
/** One character per hour from 08:00: "." free, anything else is not. "|" leaves an hour out. */
function grid(pattern: string): Slot[] {
  const statuses: Record<string, SlotStatus> = { ".": "free", x: "taken", p: "past", b: "blocked", m: "mine" };
  return [...pattern].flatMap((mark, index) =>
    mark === "|"
      ? []
      : [
          {
            startsAt: at(8 + index),
            endsAt: at(9 + index),
            localStart: "",
            localEnd: "",
            status: statuses[mark] ?? "free",
            peak: false,
            priceMinor: 30_000,
            feeMinor: 1_500,
            totalMinor: 31_500,
          },
        ],
  );
}
const pick = (hour: number, count: number): Selection => ({ startsAt: at(hour), count });

describe("longestRun", () => {
  it("stops at a slot that is not free, at the limit and at the end of the day", () => {
    expect(longestRun(grid("..x."), at(8), 4)).toBe(2);
    expect(longestRun(grid("......"), at(8), 4)).toBe(4);
    expect(longestRun(grid("..."), at(9), 4)).toBe(2);
    expect(longestRun(grid("x..."), at(8), 4)).toBe(0);
    expect(longestRun(grid("..."), at(23), 4)).toBe(0);
  });

  it("does not jump over an hour the pitch is closed for", () => {
    expect(longestRun(grid(".|.."), at(8), 4)).toBe(1);
  });
});

describe("tapSlot", () => {
  const day = grid("......x..");

  it("starts with one hour", () => {
    expect(tapSlot(day, null, at(9), 4).selection).toEqual(pick(9, 1));
  });

  it("grows on either side", () => {
    expect(tapSlot(day, pick(9, 1), at(10), 4).selection).toEqual(pick(9, 2));
    expect(tapSlot(day, pick(9, 2), at(8), 4).selection).toEqual(pick(8, 3));
  });

  it("shrinks from its ends and clears on the only hour", () => {
    expect(tapSlot(day, pick(9, 3), at(11), 4).selection).toEqual(pick(9, 2));
    expect(tapSlot(day, pick(9, 3), at(9), 4).selection).toEqual(pick(10, 2));
    expect(tapSlot(day, pick(9, 1), at(9), 4).selection).toBeNull();
  });

  it("starts again from anywhere else, so hours always stay consecutive", () => {
    expect(tapSlot(day, pick(8, 2), at(12), 4).selection).toEqual(pick(12, 1));
    expect(tapSlot(day, pick(8, 3), at(9), 4).selection).toEqual(pick(9, 1));
    expect(tapSlot(day, pick(13, 1), at(15), 4).selection).toEqual(pick(15, 1));
  });

  it("says when the limit is reached and keeps the selection", () => {
    expect(tapSlot(day, pick(8, 4), at(12), 4)).toEqual({ selection: pick(8, 4), limitReached: true });
  });

  it("ignores hours that cannot be booked", () => {
    expect(tapSlot(day, pick(13, 1), at(14), 4)).toEqual({ selection: pick(13, 1), limitReached: false });
  });

  it("starts again when the old selection belongs to another day", () => {
    expect(tapSlot(day, { startsAt: "2027-01-19T10:00:00.000Z", count: 2 }, at(9), 4).selection).toEqual(pick(9, 1));
  });
});

describe("selection after a refresh", () => {
  it("is no longer bookable once one of its hours is gone", () => {
    expect(isBookable(grid("...."), pick(8, 3), 4)).toBe(true);
    expect(isBookable(grid(".x.."), pick(8, 3), 4)).toBe(false);
    expect(isBookable(grid("...."), { startsAt: at(20), count: 1 }, 4)).toBe(false);
  });

  it("lists its slots and what they come to", () => {
    const chosen = selectedSlots(grid("...."), pick(9, 2));
    expect(chosen.map((slot) => slot.startsAt)).toEqual([at(9), at(10)]);
    expect(selectionTotal(chosen)).toBe(63_000);
    expect(selectedSlots(grid("...."), null)).toEqual([]);
  });
});

describe("mergeSlots", () => {
  it("joins slots that touch, in any order", () => {
    const [a, b, c, d] = grid("....") as [Slot, Slot, Slot, Slot];
    expect(mergeSlots([b, a])).toEqual([{ startsAt: a.startsAt, endsAt: b.endsAt, count: 2 }]);
    expect(mergeSlots([a, d])).toHaveLength(2);
    expect(mergeSlots([c])).toEqual([{ startsAt: c.startsAt, endsAt: c.endsAt, count: 1 }]);
    expect(mergeSlots([])).toEqual([]);
  });
});
