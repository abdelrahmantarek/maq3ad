import { describe, expect, it } from "vitest";
import ar from "@/i18n/ar/schedule";
import en from "@/i18n/en/schedule";
import { timeLeftText } from "./countdown";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe("time left in words", () => {
  it("says the two largest units", () => {
    expect(timeLeftText(3 * DAY + 4 * HOUR + 9 * MINUTE, 0, en.units, "en")).toBe("3 days and 4 hours");
    expect(timeLeftText(DAY + 20 * MINUTE, 0, en.units, "en")).toBe("1 day");
    expect(timeLeftText(20_000, 0, en.units, "en")).toBe("1 minute");
    expect(timeLeftText(0, 0, en.units, "en")).toBeNull();
  });

  it("uses the Arabic counted noun each number asks for", () => {
    const left = (ms: number) => timeLeftText(ms, 0, ar.units, "ar");
    expect(left(2 * HOUR + 5 * MINUTE)).toBe("ساعتان و٥ دقائق");
    expect(left(DAY)).toBe("يوم");
    expect(left(3 * DAY)).toBe("٣ أيام");
    expect(left(11 * DAY)).toBe("١١ يومًا");
    expect(left(100 * DAY)).toBe("١٠٠ يوم");
  });
});
