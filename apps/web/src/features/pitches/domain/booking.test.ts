import { describe, expect, it } from "vitest";
import type { Slot, SlotStatus } from "../api/types";
import { cancelDeadline, moveOptions, neverConfirmed } from "./booking";
import { parseDraft } from "./draft";
import { chooseFeatured } from "./filters";

const at = (hour: number) => new Date(Date.UTC(2027, 0, 22, hour)).toISOString();

function slot(hour: number, status: SlotStatus, totalMinor = 10_000): Slot {
  return {
    startsAt: at(hour),
    endsAt: at(hour + 1),
    localStart: `${hour}:00`,
    localEnd: `${hour + 1}:00`,
    status,
    peak: totalMinor > 10_000,
    priceMinor: totalMinor,
    feeMinor: 0,
    totalMinor,
  };
}

function booking(hours: number[], totalMinor: number) {
  return {
    startsAt: at(hours[0] ?? 0),
    slots: hours.length,
    lines: hours.map((hour) => slot(hour, "mine")),
    pricing: { subtotalMinor: totalMinor, feesMinor: 0, totalMinor, currency: "SAR" as const },
  };
}

describe("moveOptions", () => {
  it("offers free runs of the same length and total", () => {
    const day = { slots: [slot(8, "free"), slot(9, "free"), slot(10, "taken"), slot(11, "free"), slot(12, "free", 15_000)] };
    expect(moveOptions(day, booking([15, 16], 20_000)).map((option) => option.startsAt)).toEqual([at(8)]);
    expect(moveOptions(day, booking([15, 16], 25_000))).toEqual([{ startsAt: at(11), endsAt: at(13) }]);
  });

  it("lets a booking move by one hour over its own time, but not stay where it is", () => {
    const day = { slots: [slot(8, "taken"), slot(9, "mine"), slot(10, "mine"), slot(11, "free")] };
    expect(moveOptions(day, booking([9, 10], 20_000)).map((option) => option.startsAt)).toEqual([at(10)]);
  });

  it("does not use the hours of another booking of the same customer", () => {
    const day = { slots: [slot(8, "mine"), slot(9, "mine")] };
    expect(moveOptions(day, booking([9], 10_000))).toEqual([]);
  });
});

describe("neverConfirmed", () => {
  const at = "2027-01-20T10:00:00Z";
  const notice = { kind: "cancelledByStaff" as const, reason: "", at, previousStartsAt: null, needsAnswer: false };

  it("tells a hold that ended from a booking that was cancelled", () => {
    expect(neverConfirmed({ status: "expired", confirmedAt: null, changeNotice: null })).toBe(true);
    expect(neverConfirmed({ status: "cancelled", confirmedAt: null, changeNotice: null })).toBe(true);
    expect(neverConfirmed({ status: "cancelled", confirmedAt: at, changeNotice: null })).toBe(false);
    expect(neverConfirmed({ status: "held", confirmedAt: null, changeNotice: null })).toBe(false);
    // Staff ended it: that is what its owner has to be told.
    expect(neverConfirmed({ status: "cancelled", confirmedAt: null, changeNotice: notice })).toBe(false);
  });
});

describe("cancelDeadline", () => {
  it("counts the policy's hours back from the start", () => {
    expect(cancelDeadline(at(18), { cancelUntilHoursBefore: 6 })).toBe(at(12));
  });
});

describe("parseDraft", () => {
  it("reads what was written and ignores anything else", () => {
    expect(parseDraft('{"players":8,"note":"hi"}')).toEqual({ players: 8, note: "hi" });
    expect(parseDraft('{"players":"8","note":5}')).toEqual({ players: null, note: "" });
    expect(parseDraft("null")).toEqual({ players: null, note: "" });
    expect(parseDraft("{")).toEqual({ players: null, note: "" });
    expect(parseDraft(null)).toEqual({ players: null, note: "" });
  });
});

describe("chooseFeatured", () => {
  it("shows different sports before repeating one", () => {
    const pitch = (id: string, sport: string) => ({ id, sport });
    const all = [pitch("a", "padel"), pitch("b", "padel"), pitch("c", "tennis")] as never[];
    expect(chooseFeatured(all, 2)).toEqual([all[0], all[2]]);
    expect(chooseFeatured(all, 5)).toEqual([all[0], all[2], all[1]]);
  });
});
