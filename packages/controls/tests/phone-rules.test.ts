import { beforeAll, describe, expect, it } from "vitest";
import { callingCodes, countries, leadingCode } from "../src/countries";
import {
  displayPhone,
  joinPhone,
  loadPhoneRules,
  nationalForm,
  phoneRulesLoaded,
  splitPhone,
  toE164,
  typedPhone,
} from "../src/phone-rules";

const homeMobiles = [
  ["+966501234567", "SA", "050 123 4567"],
  ["+966591234567", "SA", "059 123 4567"],
  ["+201000000000", "EG", "010 00000000"],
  ["+201512345678", "EG", "015 12345678"],
] as const;

describe("calling codes", () => {
  it("knows every country once", () => {
    expect(countries.length).toBeGreaterThan(230);
    expect(new Set(countries).size).toBe(countries.length);
    expect(callingCodes.SA).toBe("966");
    expect(callingCodes.EG).toBe("20");
    expect(callingCodes.CA).toBe("1");
  });

  it("finds the code a number begins with, and its main country", () => {
    expect(leadingCode("966501234567")).toEqual({ code: "966", country: "SA" });
    expect(leadingCode("201012345678")).toEqual({ code: "20", country: "EG" });
    expect(leadingCode("14165550123")).toEqual({ code: "1", country: "US" });
    expect(leadingCode("2")).toBeNull();
    expect(leadingCode("")).toBeNull();
  });

  it("has no code that begins another one", () => {
    const codes = [...new Set(Object.values(callingCodes))];
    for (const code of codes) {
      expect(codes.filter((other) => other !== code && other.startsWith(code))).toEqual([]);
    }
  });
});

describe("the field's text", () => {
  it("is the code and the number as typed", () => {
    expect(joinPhone("SA", "050 123 4567")).toBe("+966 050 123 4567");
    expect(joinPhone("EG", "1012345678 ")).toBe("+20 1012345678 ");
    expect(joinPhone("SA", "")).toBe("");
  });

  it("splits back into the same parts", () => {
    for (const [country, national] of [
      ["SA", "050 123 4567"],
      ["EG", "010 1234 5678 "],
      ["CA", "(416) 555-0123"],
      ["SA", "+2"],
      ["SA", " 5"],
    ] as const) {
      expect(splitPhone(joinPhone(country, national), country)).toEqual({ country, national });
    }
  });

  it("reads a stored number, and keeps the country in use when the code is its own", () => {
    expect(splitPhone("+201012345678", "SA")).toEqual({ country: "EG", national: "1012345678" });
    expect(splitPhone("+20 101 234 5678", "SA")).toEqual({ country: "EG", national: "101 234 5678" });
    expect(splitPhone("+14165550123", "CA")).toEqual({ country: "CA", national: "4165550123" });
    expect(splitPhone("+14165550123", "SA")).toEqual({ country: "US", national: "4165550123" });
    expect(splitPhone("", "SA")).toEqual({ country: "SA", national: "" });
    expect(splitPhone("0501234567", "SA")).toEqual({ country: "SA", national: "0501234567" });
  });
});

describe("typing into the number's box", () => {
  it("keeps a number without a code in the country in use", () => {
    expect(typedPhone("0501234567", "SA")).toEqual({ country: "SA", national: "0501234567" });
    expect(typedPhone("٠٥٠ ١٢٣", "SA")).toEqual({ country: "SA", national: "050 123" });
  });

  it("takes the country of a number that brings its code", () => {
    expect(typedPhone("+201012345678", "SA")).toEqual({ country: "EG", national: "1012345678" });
    expect(typedPhone("+20 101 234 5678", "SA")).toEqual({ country: "EG", national: "101 234 5678" });
    expect(typedPhone("00966 50 123 4567", "EG")).toEqual({ country: "SA", national: "50 123 4567" });
    expect(typedPhone("+1 (416) 555-0123", "CA")).toEqual({ country: "CA", national: "(416) 555-0123" });
  });

  it("waits until the code is complete", () => {
    expect(typedPhone("+", "SA")).toEqual({ country: "SA", national: "+" });
    expect(typedPhone("+2", "SA")).toEqual({ country: "SA", national: "+2" });
    expect(typedPhone("+20", "SA")).toEqual({ country: "EG", national: "" });
    expect(typedPhone("00", "SA")).toEqual({ country: "SA", national: "00" });
    expect(typedPhone("0096", "SA")).toEqual({ country: "SA", national: "0096" });
  });
});

function accepts(): void {
  it("accepts the ways people write a number", () => {
    expect(toE164("+966 050 123 4567", "SA")).toBe("+966501234567");
    expect(toE164("+966 50 123 4567", "SA")).toBe("+966501234567");
    expect(toE164("+966 ٠٥٠١٢٣٤٥٦٧", "SA")).toBe("+966501234567");
    expect(toE164("0501234567", "SA")).toBe("+966501234567");
    expect(toE164("00966501234567", "EG")).toBe("+966501234567");
    expect(toE164("+20 010 1234 5678", "SA")).toBe("+201012345678");
    expect(toE164("+201012345678", "SA")).toBe("+201012345678");
    expect(toE164("01012345678", "EG")).toBe("+201012345678");
    expect(toE164("+44 7700 900616", "SA")).toBe("+447700900616");
    expect(toE164("+1 (416) 555-0123", "SA")).toBe("+14165550123");
  });

  it("refuses what cannot be a phone number", () => {
    expect(toE164("", "SA")).toBeNull();
    expect(toE164("+966", "SA")).toBeNull();
    expect(toE164("+966 12", "SA")).toBeNull();
    expect(toE164("+966 +2", "SA")).toBeNull();
    expect(toE164("+966 05x 123 4567", "SA")).toBeNull();
    expect(toE164("hello", "SA")).toBeNull();
    expect(toE164("12345", "SA")).toBeNull();
    expect(toE164("+966 05012345", "SA")).toBeNull();
    expect(toE164("+966 050123456789", "SA")).toBeNull();
    expect(toE164("+20 101 234 567", "SA")).toBeNull();
    expect(toE164("+20 0161234567", "SA")).toBeNull();
    expect(toE164("+999 123456789", "SA")).toBeNull();
  });

  it("takes only a number of the Saudi plan under the Saudi code", () => {
    expect(toE164("+966 011 234 5678", "SA")).toBe("+966112345678");
    expect(toE164("+966 800 123 4567", "SA")).toBe("+9668001234567");
    expect(toE164("+966 9200 12345", "SA")).toBe("+966920012345");
    // An Egyptian mobile typed without changing the country is not a Saudi number.
    for (const mobile of ["0100 123 4567", "0111 123 4567", "0122 123 4567", "0155 123 4567"]) {
      expect(toE164(`+966 ${mobile}`, "SA")).toBeNull();
      expect(toE164(mobile, "SA")).toBeNull();
    }
  });
}

describe("before the numbering plans are loaded", () => {
  it("has not loaded them", () => {
    expect(phoneRulesLoaded()).toBe(false);
    expect(nationalForm("+1 4165550123", "US")).toBeNull();
  });
  accepts();

  it("already writes the mobiles of the two home countries", () => {
    for (const [e164, country, national] of homeMobiles) {
      expect(nationalForm(e164, "SA")).toEqual({ country, national });
    }
    expect(nationalForm("+966 0501234567", "SA")).toEqual({ country: "SA", national: "050 123 4567" });
    expect(nationalForm("+966 0501", "SA")).toBeNull();
    expect(nationalForm("+966 0100 123 4567", "SA")).toBeNull();
  });
});

describe("with the numbering plans", () => {
  beforeAll(async () => {
    await loadPhoneRules();
  });

  it("has loaded them", () => {
    expect(phoneRulesLoaded()).toBe(true);
  });
  accepts();

  it("refuses a number of the wrong length for its country", () => {
    expect(toE164("+44 77009006", "SA")).toBeNull();
    expect(toE164("+1 41655501", "SA")).toBeNull();
  });

  it("writes the home mobiles as it did without them, so that none changes on the screen", () => {
    for (const [e164, country, national] of homeMobiles) {
      expect(nationalForm(e164, "SA")).toEqual({ country, national });
    }
  });

  it("writes a whole number the way its country does", () => {
    expect(nationalForm("+966 0501234567", "SA")).toEqual({ country: "SA", national: "050 123 4567" });
    expect(nationalForm("+966 501234567", "SA")).toEqual({ country: "SA", national: "050 123 4567" });
    expect(nationalForm("+1 4165550123", "US")).toEqual({ country: "CA", national: "(416) 555-0123" });
    expect(nationalForm("+966 0501", "SA")).toBeNull();
    expect(nationalForm("+966 0100 123 4567", "SA")).toBeNull();
    expect(nationalForm("+966 +2", "SA")).toBeNull();
  });

  it("reads its own writing back to the same number", () => {
    for (const number of ["+966501234567", "+201012345678", "+447700900616", "+14165550123", "+79123456789", "+390669821234"]) {
      const tidy = nationalForm(number, "SA");
      expect(tidy).not.toBeNull();
      expect(toE164(joinPhone(tidy!.country, tidy!.national), tidy!.country)).toBe(number);
    }
  });
});

describe("displayPhone", () => {
  it("groups the numbers of the two home countries and leaves the rest readable", () => {
    expect(displayPhone("+966501234567")).toBe("+966 50 123 4567");
    expect(displayPhone("+201012345678")).toBe("+20 101 234 5678");
    expect(displayPhone("+447700900616")).toBe("+44 7700900616");
    expect(displayPhone("not a number")).toBe("not a number");
  });
});
