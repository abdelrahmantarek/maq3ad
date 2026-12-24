import { describe, expect, it } from "vitest";
import { searchKey, searchMatches, toLatinDigits } from "../src/search";

describe("toLatinDigits", () => {
  it("turns Arabic and Persian digits into 0-9", () => {
    expect(toLatinDigits("٠١٢٣٤٥٦٧٨٩")).toBe("0123456789");
    expect(toLatinDigits("۰۱۲۳۴۵۶۷۸۹")).toBe("0123456789");
    expect(toLatinDigits("+٩٦٦ 50")).toBe("+966 50");
  });
});

describe("searchKey", () => {
  it("ignores case, accents and extra spaces", () => {
    expect(searchKey("  São   Tomé ")).toBe("sao tome");
  });

  it("gives one spelling to the Arabic letters typed either way", () => {
    expect(searchKey("الإمارات")).toBe(searchKey("الامارات"));
    expect(searchKey("أَلْمَانِيَا")).toBe(searchKey("المانيا"));
    expect(searchKey("السعودية")).toBe(searchKey("السعوديه"));
    expect(searchKey("مستشفى")).toBe(searchKey("مستشفي"));
    expect(searchKey("مـــصـــر")).toBe("مصر");
  });
});

describe("searchMatches", () => {
  const key = searchKey("المملكة العربية السعودية Saudi Arabia SA +966 00966");

  it("finds every word of the query, in any order", () => {
    expect(searchMatches(key, "السعودية المملكة")).toBe(true);
    expect(searchMatches(key, "saudi")).toBe(true);
    expect(searchMatches(key, "SAUDI arabia")).toBe(true);
    expect(searchMatches(key, "saudi egypt")).toBe(false);
  });

  it("finds a calling code typed with either kind of digits", () => {
    expect(searchMatches(key, "+966")).toBe(true);
    expect(searchMatches(key, "966")).toBe(true);
    expect(searchMatches(key, "٩٦٦")).toBe(true);
    expect(searchMatches(key, "+20")).toBe(false);
  });

  it("matches everything when nothing is typed", () => {
    expect(searchMatches(key, "   ")).toBe(true);
  });
});
