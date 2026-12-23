import { describe, expect, it } from "vitest";
import { addDays, instantOf, isDateKey, isoOf, localParts, weekdayOf } from "./zoned-time";

const cairo = "Africa/Cairo";
const iso = (date: string, time: string) => isoOf(instantOf(date, time, cairo));

describe("calendar dates", () => {
  it("rolls over months, years and leap days", () => {
    expect(addDays("2027-01-31", 1)).toBe("2027-02-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("accepts real dates only", () => {
    expect(isDateKey("2027-02-28")).toBe(true);
    for (const bad of ["2027-02-30", "2027-13-01", "2027-2-3", "", "today", "<script>"]) {
      expect(isDateKey(bad)).toBe(false);
    }
  });

  it("knows the weekday", () => {
    expect(weekdayOf("2027-01-22")).toBe(5);
    expect(weekdayOf("2027-01-24")).toBe(0);
  });
});

describe("times in the pitch's zone", () => {
  it("converts winter and summer times with their own offsets", () => {
    expect(iso("2027-01-22", "18:00")).toBe("2027-01-22T16:00:00Z");
    expect(iso("2027-07-22", "18:00")).toBe("2027-07-22T15:00:00Z");
  });

  it("reads 24:00 as the start of the next day", () => {
    expect(iso("2027-01-22", "24:00")).toBe(iso("2027-01-23", "00:00"));
  });

  it("moves a skipped time to the first moment that exists", () => {
    // Clocks go from 00:00 to 01:00 on Friday 30 April 2027.
    expect(iso("2027-04-30", "00:00")).toBe("2027-04-29T22:00:00Z");
    expect(iso("2027-04-30", "00:30")).toBe("2027-04-29T22:00:00Z");
    expect(localParts("2027-04-29T22:00:00Z", cairo)).toEqual({ date: "2027-04-30", time: "01:00" });
  });

  it("takes the first of two equal times when clocks go back", () => {
    // Thursday 28 October 2027 has two hours that start at 23:00.
    expect(iso("2027-10-28", "23:00")).toBe("2027-10-28T20:00:00Z");
    expect(localParts("2027-10-28T21:00:00Z", cairo)).toEqual({ date: "2027-10-28", time: "23:00" });
    expect(iso("2027-10-28", "24:00")).toBe("2027-10-28T22:00:00Z");
  });
});
