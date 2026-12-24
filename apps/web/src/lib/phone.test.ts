import { describe, expect, it } from "vitest";
import { formatPhone, normalizePhone, toLatinDigits } from "./phone";

describe("normalizePhone", () => {
  it.each([
    ["+966 050 123 4567", "+966501234567"],
    ["+966 50 123 4567", "+966501234567"],
    ["0501234567", "+966501234567"],
    ["٠٥٠ ١٢٣ ٤٥٦٧", "+966501234567"],
    ["00966501234567", "+966501234567"],
    ["+20 010 1234 5678", "+201012345678"],
    ["+20 10 1234-5678", "+201012345678"],
    ["00201012345678", "+201012345678"],
    ["\u200e+20 1012345678\u200f", "+201012345678"],
    ["+44 7700 900616", "+447700900616"],
  ])("reads %s", (typed, expected) => {
    expect(normalizePhone(typed)).toBe(expected);
  });

  it.each([
    "",
    "abc",
    "12345",
    "+966 05012345",
    "+966 050123456789",
    "+20 0101234567",
    "+2010123456789",
    "+20 01312345678",
    "+0123456789",
    "+966 +2",
  ])("refuses %j", (typed) => {
    expect(normalizePhone(typed)).toBeNull();
  });
});

it("turns Arabic and Persian digits into Latin ones", () => {
  expect(toLatinDigits("٠١٢٣٤٥٦٧٨٩ ۰۱۲")).toBe("0123456789 012");
});

it("groups the mobile numbers of the two home countries", () => {
  expect(formatPhone("+966501234567")).toBe("+966 50 123 4567");
  expect(formatPhone("+201012345678")).toBe("+20 101 234 5678");
});
