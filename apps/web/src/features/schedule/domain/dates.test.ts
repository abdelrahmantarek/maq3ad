import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  daysBetween,
  isDate,
  localParts,
  monthGrid,
  weekDates,
  weekStart,
  weekdayOf,
  zonedInstant,
} from "./dates";

const cairo = "Africa/Cairo";

describe("plain dates", () => {
  it("accepts real dates only", () => {
    expect(isDate("2026-02-28")).toBe(true);
    for (const bad of ["2026-02-29", "2026-13-01", "26-1-1", "", null, undefined, "2026-01-01T00:00", "1999-01-01"]) {
      expect(isDate(bad)).toBe(false);
    }
  });

  it("moves by days and months across year ends and short months", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonths("2026-12-15", 1)).toBe("2027-01-15");
    expect(addMonths("2027-01-15", -1)).toBe("2026-12-15");
    expect(daysBetween("2026-12-30", "2027-01-02")).toBe(3);
  });

  it("starts the week on Saturday", () => {
    expect(weekdayOf("2026-12-26")).toBe(6);
    expect(weekStart("2026-12-26")).toBe("2026-12-26");
    expect(weekStart("2026-12-25")).toBe("2026-12-19");
    expect(weekDates("2026-12-23")).toEqual([
      "2026-12-19",
      "2026-12-20",
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
    ]);
  });
});

describe("month grid", () => {
  it("covers the month in whole weeks", () => {
    const weeks = monthGrid("2027-01-22");
    expect(weeks[0]?.[0]).toEqual({ date: "2026-12-26", inMonth: false });
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    const days = weeks.flat().filter((cell) => cell.inMonth);
    expect(days).toHaveLength(31);
    expect(weeks.at(-1)?.some((cell) => cell.inMonth)).toBe(true);
  });

  it("needs four to six weeks", () => {
    // February 2025 starts on a Saturday and has 28 days.
    expect(monthGrid("2025-02-01")).toHaveLength(4);
    // January 2027 starts on a Friday and has 31 days.
    expect(monthGrid("2027-01-01")).toHaveLength(6);
  });
});

describe("time zone crossings", () => {
  it("reads the wall clock of the place", () => {
    expect(localParts("2027-01-22T22:30:00Z", cairo)).toEqual({ date: "2027-01-23", time: "00:30" });
    // Summer time: three hours ahead of UTC.
    expect(localParts("2026-07-01T21:15:00Z", cairo)).toEqual({ date: "2026-07-02", time: "00:15" });
  });

  it("finds the instant of a local time in winter and in summer", () => {
    expect(new Date(zonedInstant("2027-01-22", "20:00", cairo)).toISOString()).toBe("2027-01-22T18:00:00.000Z");
    expect(new Date(zonedInstant("2026-07-01", "20:00", cairo)).toISOString()).toBe("2026-07-01T17:00:00.000Z");
  });

  it("stays right on the days the clocks change", () => {
    // Egypt: last Friday of April forward, last Thursday of October back.
    for (const [date, time] of [
      ["2026-04-23", "23:00"],
      ["2026-04-24", "01:00"],
      ["2026-04-24", "12:00"],
      ["2026-10-29", "12:00"],
      ["2026-10-30", "00:00"],
      ["2026-10-30", "12:00"],
    ] as const) {
      expect(localParts(zonedInstant(date, time, cairo), cairo)).toEqual({ date, time });
    }
  });
});
