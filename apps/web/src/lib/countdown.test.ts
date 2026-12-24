import { describe, expect, it } from "vitest";
import { formatClock, milestoneBetween, remainingOf } from "./countdown";

describe("remainingOf", () => {
  it("splits the time left into whole units", () => {
    expect(remainingOf(((3 * 24 + 5) * 3600 + 12 * 60 + 4) * 1000)).toEqual({ days: 3, hours: 5, minutes: 12, seconds: 4 });
  });

  it("never shows zero while time remains, and never goes below it", () => {
    expect(remainingOf(1).seconds).toBe(1);
    expect(remainingOf(-5000)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  });
});

describe("formatClock", () => {
  it("keeps two digits for minutes and seconds", () => {
    expect(formatClock(9 * 60_000 + 5000, "en")).toBe("09:05");
  });

  it("adds hours from one hour up, days included", () => {
    expect(formatClock(3_600_000 + 5 * 60_000 + 9000, "en")).toBe("1:05:09");
    expect(formatClock(25 * 3_600_000, "en")).toBe("25:00:00");
  });

  it("writes the same digits in Arabic", () => {
    expect(formatClock(62_000, "ar")).toBe("01:02");
  });
});

describe("milestoneBetween", () => {
  it("speaks at five minutes, one minute and the end only", () => {
    expect(milestoneBetween(300_500, 299_500)).toBe("fiveMinutes");
    expect(milestoneBetween(60_500, 59_500)).toBe("oneMinute");
    expect(milestoneBetween(500, 0)).toBe("ended");
    expect(milestoneBetween(200_000, 199_000)).toBeNull();
    expect(milestoneBetween(0, 0)).toBeNull();
  });

  it("reports the latest one after a pause that skipped others", () => {
    expect(milestoneBetween(400_000, 30_000)).toBe("oneMinute");
    expect(milestoneBetween(400_000, -1)).toBe("ended");
  });
});
