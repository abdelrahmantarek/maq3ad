import { describe, expect, it } from "vitest";
import { sampleCredentials } from "./sample";
import { checkEmail, checkNewPassword } from "./validation";

describe("sample sign-in", () => {
  it("always passes the rules of a demo registration, and differs every time", () => {
    const made = Array.from({ length: 50 }, sampleCredentials);
    for (const { email, password } of made) {
      expect(checkEmail(email, { demo: true })).toBeNull();
      expect(checkNewPassword(password)).toBeNull();
    }
    expect(new Set(made.map(({ email }) => email)).size).toBe(50);
  });
});
