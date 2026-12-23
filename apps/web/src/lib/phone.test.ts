import { describe, expect, it } from "vitest";
import { formatPhone, normalizePhone, toLatinDigits } from "./phone";

describe("normalizePhone", () => {
  it.each([
    ["01012345678", "+201012345678"],
    ["010 1234-5678", "+201012345678"],
    ["٠١٠١٢٣٤٥٦٧٨", "+201012345678"],
    ["1012345678", "+201012345678"],
    ["+20 10 1234 5678", "+201012345678"],
    ["00201012345678", "+201012345678"],
    ["+966501234567", "+966501234567"],
    ["\u200e+20 1012345678\u200f", "+201012345678"],
  ])("reads %s", (typed, expected) => {
    expect(normalizePhone(typed)).toBe(expected);
  });

  it.each(["", "abc", "0101234567", "+2010123456789", "01312345678", "12345", "+0123456789"])("refuses %j", (typed) => {
    expect(normalizePhone(typed)).toBeNull();
  });
});

it("turns Arabic and Persian digits into Latin ones", () => {
  expect(toLatinDigits("٠١٢٣٤٥٦٧٨٩ ۰۱۲")).toBe("0123456789 012");
});

it("groups an Egyptian mobile number and leaves others alone", () => {
  expect(formatPhone("+201012345678")).toBe("+20 101 234 5678");
  expect(formatPhone("+966501234567")).toBe("+966501234567");
});
