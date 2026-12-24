import { describe, expect, it } from "vitest";
import { countryName, formatAmount, formatDay, formatInstant, formatMoney, localDateOf, siteDigits } from "./format";

const plain = (text: string) => text.replace(/[\u200e\u200f\u061c]/g, "").replace(/\u00a0/g, " ");

describe("formatMoney", () => {
  it("drops the decimals of whole riyals and keeps real halalas", () => {
    expect(plain(formatMoney(126000, "SAR", "en"))).toBe("SAR 1,260");
    expect(plain(formatMoney(126050, "SAR", "en"))).toBe("SAR 1,260.50");
  });

  it("leaves no dot after the Arabic symbol, so a price can end a sentence", () => {
    expect(plain(formatMoney(126000, "SAR", "ar"))).toBe("1,260 ر.س");
  });
});

it("writes the figure alone for the sign to stand next to", () => {
  expect(formatAmount(126000, "en")).toBe("1,260");
  expect(formatAmount(126050, "en")).toBe("1,260.50");
  expect(formatAmount(126000, "ar")).toBe("1,260");
  expect(formatAmount(126050, "ar")).toBe("1,260.50");
});

it("writes the server's numbers in the site's digits", () => {
  expect(siteDigits("دور المجموعات · الجولة ١٠")).toBe("دور المجموعات · الجولة 10");
  expect(siteDigits("Matchday 3")).toBe("Matchday 3");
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
