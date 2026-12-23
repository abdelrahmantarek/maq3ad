import { describe, expect, it } from "vitest";
import { profileChanges } from "./changes";

const stored = { name: "Demo Visitor", phone: "+201000000000", locale: "ar" as const };

describe("profile changes", () => {
  it("sends only what was edited", () => {
    expect(profileChanges(stored, { ...stored })).toBeNull();
    expect(profileChanges(stored, { ...stored, locale: "en" })).toEqual({ locale: "en" });
    expect(profileChanges(stored, { ...stored, phone: null })).toEqual({ phone: null });
    expect(profileChanges({ ...stored, name: null }, { ...stored, name: "" })).toBeNull();
  });
});
