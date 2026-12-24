import { describe, expect, it } from "vitest";
import { fill, plural, splitTemplate } from "./text";

it("fills placeholders and leaves unknown ones visible", () => {
  expect(fill("Page {page} of {count}", { page: 2 })).toBe("Page 2 of {count}");
});

it("splits a template around its placeholders", () => {
  expect(splitTemplate("Read {terms} first.")).toEqual([{ text: "Read " }, { slot: "terms" }, { text: " first." }]);
});

describe("plural", () => {
  const seats = { one: "مقعد واحد", two: "مقعدان", few: "{n} مقاعد", many: "{n} مقعدًا", other: "{n} مقعد" };

  it("uses the six Arabic forms", () => {
    expect([1, 2, 3, 11, 100].map((n) => plural("ar", n, seats))).toEqual([
      "مقعد واحد",
      "مقعدان",
      "3 مقاعد",
      "11 مقعدًا",
      "100 مقعد",
    ]);
  });

  it("falls back to other", () => {
    expect(plural("en", 0, { one: "{n} seat", other: "{n} seats" })).toBe("0 seats");
  });
});
