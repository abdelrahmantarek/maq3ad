import { describe, expect, it } from "vitest";
import { countryName, formatDay, formatInstant, formatMoney, localDateOf } from "./format";

const plain = (text: string) => text.replace(/[\u200e\u200f\u061c]/g, "").replace(/\u00a0/g, " ");

describe("formatMoney", () => {
  it("drops the decimals of whole pounds and keeps real piastres", () => {
    expect(plain(formatMoney(126000, "EGP", "en"))).toBe("EGP 1,260");
    expect(plain(formatMoney(126050, "EGP", "en"))).toBe("EGP 1,260.50");
  });

  it("leaves no dot after the Arabic symbol, so a price can end a sentence", () => {
    expect(plain(formatMoney(126000, "EGP", "ar"))).toBe("١٬٢٦٠ ج.م");
  });
});

describe("dates", () => {
  it("shows an instant on the clock of the venue, whatever the device says", () => {
    expect(formatInstant("2026-07-15T18:00:00Z", "Africa/Cairo", "en", "time")).toMatch(/^9:00\s?pm$|^21:00$/);
  });

  it("finds the venue's calendar day after midnight", () => {
    expect(localDateOf("2026-07-15T21:30:00Z", "Africa/Cairo")).toBe("2026-07-16");
  });

  it("formats a calendar date without moving it", () => {
    expect(formatDay("2026-12-23", "en", "date")).toBe("23 Dec 2026");
  });
});

it("names a country, and returns a code it does not know", () => {
  expect(countryName("DE", "ar")).toBe("ألمانيا");
  expect(countryName("not a code", "en")).toBe("not a code");
});
