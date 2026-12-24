import { describe, expect, it } from "vitest";
import { readLinkSecret, safeReturnPath, withReturnPath } from "./return-path";

describe("return path", () => {
  it("keeps paths of this site", () => {
    expect(safeReturnPath("/ar/bookings", "/ar")).toBe("/ar/bookings");
    expect(safeReturnPath("/en/matches?month=2027-01#list", "/en")).toBe("/en/matches?month=2027-01#list");
  });

  it("refuses anything that could leave the site", () => {
    for (const bad of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "/ar\\..\\x",
      "/ar/../../evil",
      "/ar/..//evil.example",
      "javascript:alert(1)",
      "/api/app/v1/me",
      "/ar\n/x",
      "",
      null,
      undefined,
    ]) {
      expect(safeReturnPath(bad, "/ar")).toBe("/ar");
    }
  });

  it("never returns to an auth page", () => {
    expect(safeReturnPath("/ar/login?next=/ar/login", "/ar/account")).toBe("/ar/account");
    expect(withReturnPath("/ar/login", "/ar/register")).toBe("/ar/login");
    expect(withReturnPath("/ar/login", "/ar/pitches/marsa-7?date=2027-01-01")).toBe(
      "/ar/login?next=%2Far%2Fpitches%2Fmarsa-7%3Fdate%3D2027-01-01",
    );
  });

  it("reads e-mailed links from the fragment first", () => {
    const userId = "00000009-0000-4000-8000-000000000002";
    expect(readLinkSecret({ hash: `#userId=${userId}&token=a%2Bb`, search: "" })).toEqual({ userId, token: "a+b" });
    expect(readLinkSecret({ hash: "", search: `?userId=${userId}&token=t` })).toEqual({ userId, token: "t" });
    expect(readLinkSecret({ hash: "#token=t", search: "" })).toBeNull();
    expect(readLinkSecret({ hash: `#userId=${userId.slice(0, 20)}&token=t`, search: "" })).toBeNull();
  });
});
