import { describe, expect, it } from "vitest";
import { checkEmail, checkName, checkNewPassword, checkOptionalPhone, isReservedEmail } from "./validation";

describe("account fields", () => {
  it("wants a name of reasonable length", () => {
    expect(checkName("   ")).toBe("required");
    expect(checkName("منى")).toBeNull();
    expect(checkName("a".repeat(101))).toBe("nameTooLong");
  });

  it("checks e-mail addresses", () => {
    expect(checkEmail("")).toBe("required");
    for (const bad of ["a", "a@", "@b.com", "a@b", "a b@c.com", "a@b..com"]) expect(checkEmail(bad)).toBe("emailInvalid");
    expect(checkEmail(" Fan@Example.com ")).toBeNull();
  });

  it("only takes reserved domains in demo mode", () => {
    for (const ok of ["a@example.com", "a@example.org", "a@example.net", "a@mail.test"]) {
      expect(isReservedEmail(ok)).toBe(true);
    }
    for (const no of ["a@notexample.com", "a@example.com.eg", "a@latest", "a@contest"]) {
      expect(isReservedEmail(no)).toBe(false);
    }
    expect(checkEmail("fan@mail.com", { demo: true })).toBe("emailDemoOnly");
  });

  it("applies the password rule", () => {
    expect(checkNewPassword("")).toBe("required");
    expect(checkNewPassword("abc123")).toBe("passwordTooShort");
    expect(checkNewPassword("12345678")).toBe("passwordNeedsLetter");
    expect(checkNewPassword("abcdefgh")).toBe("passwordNeedsDigit");
    expect(checkNewPassword("كلمةسر٢٠٢٦")).toBeNull();
    expect(checkNewPassword(`a1${"x".repeat(127)}`)).toBe("passwordTooLong");
  });

  it("lets the phone be empty, but not wrong", () => {
    expect(checkOptionalPhone("  ")).toBeNull();
    expect(checkOptionalPhone("+966 050 123 4567")).toBeNull();
    expect(checkOptionalPhone("+20 0100 123 4567")).toBeNull();
    expect(checkOptionalPhone("+966 12")).toBe("phoneInvalid");
    expect(checkOptionalPhone("12")).toBe("phoneInvalid");
  });
});
