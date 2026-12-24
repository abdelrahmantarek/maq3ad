import { describe, expect, it } from "vitest";
import { mayStepBack, pageBar } from "./page-bar";

describe("the phone's top bar", () => {
  it("shows the site's name on the main sections", () => {
    for (const path of ["/ar/matches", "/en/pitches", "/ar/bookings", "/en/calendar"]) {
      expect(pageBar(path), path).toEqual({ kind: "tab" });
    }
    expect(pageBar("/ar")).toEqual({ kind: "other" });
    expect(pageBar("/en/nowhere")).toEqual({ kind: "other" });
  });

  it("names the pages below them and knows the page above", () => {
    expect(pageBar("/ar/matches/north-v-south")).toEqual({ kind: "inner", name: "match", parent: "/matches" });
    expect(pageBar("/ar/matches/north-v-south/seats")).toEqual({
      kind: "inner",
      name: "seats",
      parent: "/matches/north-v-south",
    });
    expect(pageBar("/en/checkout/tickets/north-v-south")).toMatchObject({ parent: "/matches/north-v-south/seats" });
    expect(pageBar("/en/pitches/palm")).toMatchObject({ name: "pitch", parent: "/pitches" });
    expect(pageBar("/ar/bookings/tickets/1")).toMatchObject({ name: "booking", parent: "/bookings" });
    expect(pageBar("/ar/reset-password")).toMatchObject({ name: "password", parent: "/login" });
  });
});

describe("the way back", () => {
  it("returns to where the visitor came from", () => {
    expect(mayStepBack("/ar/matches/a", "/ar")).toBe(true);
    expect(mayStepBack("/ar/terms", "/ar/checkout/tickets/a")).toBe(true);
  });

  it("goes back through the steps of choosing seats, and of no other page", () => {
    expect(mayStepBack("/ar/matches/a/seats", "/ar/matches/a/seats")).toBe(true);
    expect(mayStepBack("/ar/matches/a/seats", "/en/matches/a/seats")).toBe(false);
    expect(mayStepBack("/ar/matches/a/seats", "/ar/matches/a")).toBe(true);
    expect(mayStepBack("/ar/matches/a", "/ar/matches/a")).toBe(false);
  });

  it("goes to the page above when there is none, or it is over", () => {
    expect(mayStepBack("/ar/matches/a", null)).toBe(false);
    expect(mayStepBack("/ar/bookings/tickets/1", "/ar/checkout/tickets/a")).toBe(false);
    expect(mayStepBack("/ar/account", "/ar/login")).toBe(false);
    // The same page in the other language.
    expect(mayStepBack("/ar/terms", "/en/terms")).toBe(false);
  });
});
