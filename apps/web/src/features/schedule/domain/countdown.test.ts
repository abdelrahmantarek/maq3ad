import { describe, expect, it } from "vitest";
import { countText, countdownParts, timeLeftText } from "./countdown";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const ar = {
  units: {
    days: { one: "يوم واحد", two: "يومان", few: "{n} أيام", many: "{n} يومًا", other: "{n} يوم" },
    hours: { one: "ساعة", two: "ساعتان", few: "{n} ساعات", many: "{n} ساعة", other: "{n} ساعة" },
    minutes: { one: "دقيقة", two: "دقيقتان", few: "{n} دقائق", many: "{n} دقيقة", other: "{n} دقيقة" },
  },
  join: " و",
};
const en = {
  units: {
    days: { one: "{n} day", other: "{n} days" },
    hours: { one: "{n} hour", other: "{n} hours" },
    minutes: { one: "{n} minute", other: "{n} minutes" },
  },
  join: " and ",
};

describe("countdown", () => {
  it("splits what is left and stops at zero", () => {
    expect(countdownParts(2 * DAY + 3 * HOUR + 4 * MINUTE + 5000, 0)).toEqual({
      days: 2,
      hours: 3,
      minutes: 4,
      seconds: 5,
      done: false,
    });
    expect(countdownParts(1000, 1001)).toMatchObject({ seconds: 0, done: true });
    // A started second still counts, so the clock reaches zero exactly at the deadline.
    expect(countdownParts(1000, 1)).toMatchObject({ seconds: 1, done: false });
  });

  it("uses the Arabic counted noun each number asks for", () => {
    const days = (n: number) => countText(n, ar.units.days, "ar");
    expect(days(1)).toBe("يوم واحد");
    expect(days(2)).toBe("يومان");
    expect(days(3)).toBe("٣ أيام");
    expect(days(11)).toBe("١١ يومًا");
    expect(days(100)).toBe("١٠٠ يوم");
  });

  it("says the two largest units", () => {
    expect(timeLeftText(3 * DAY + 4 * HOUR + 9 * MINUTE, 0, en, "en")).toBe("3 days and 4 hours");
    expect(timeLeftText(2 * HOUR + 5 * MINUTE, 0, ar, "ar")).toBe("ساعتان و٥ دقائق");
    expect(timeLeftText(DAY + 20 * MINUTE, 0, en, "en")).toBe("1 day");
    expect(timeLeftText(20_000, 0, en, "en")).toBe("1 minute");
    expect(timeLeftText(0, 0, en, "en")).toBeNull();
  });
});
