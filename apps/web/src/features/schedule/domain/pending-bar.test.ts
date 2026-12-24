import { describe, expect, it } from "vitest";
import { completePath, hasOwnCountdown } from "./pending-bar";

const basket = { id: "hold-1", path: "/matches/falcons-stars/seats" };
const order = { id: "order-1", path: "/bookings/tickets/order-1" };
const pitch = { id: "pitch-1", path: "/bookings/pitches/pitch-1" };

it("a booking is finished at its own step, not on the page that only leads there", () => {
  expect(completePath({ kind: "pitch", ...pitch })).toBe("/checkout/pitch/pitch-1");
  expect(completePath({ kind: "match", ...order })).toBe(order.path);
  expect(completePath({ kind: "match", ...basket })).toBe(basket.path);
});

describe("where the reminder of unpaid bookings stays away", () => {
  it.each(["/ar/checkout/tickets/falcons-stars", "/en/checkout/pitch/pitch-1", "/en/checkout/pitch/another", "/ar/bookings"])(
    "%s has a clock of its own, whatever is waiting",
    (pathname) => {
      expect(hasOwnCountdown(pathname, [])).toBe(true);
      expect(hasOwnCountdown(pathname, [basket])).toBe(true);
    },
  );

  it("the seats of the match whose seats are kept, and of no other match", () => {
    expect(hasOwnCountdown("/ar/matches/falcons-stars/seats", [pitch, basket])).toBe(true);
    expect(hasOwnCountdown("/ar/matches/lions-waves/seats", [basket])).toBe(false);
    expect(hasOwnCountdown("/ar/matches/falcons-stars", [basket])).toBe(false);
    // The seats became an order: choosing more seats has no clock for it.
    expect(hasOwnCountdown("/ar/matches/falcons-stars/seats", [order])).toBe(false);
  });

  it("the page of the booking itself, and of no other booking", () => {
    expect(hasOwnCountdown("/en/bookings/tickets/order-1", [order])).toBe(true);
    expect(hasOwnCountdown("/en/bookings/pitches/pitch-1", [order, pitch])).toBe(true);
    expect(hasOwnCountdown("/en/bookings/pitches/pitch-1", [order])).toBe(false);
    expect(hasOwnCountdown("/en/bookings/pitches/pitch-10", [pitch])).toBe(false);
  });

  it.each(["/ar", "/en/calendar", "/ar/matches", "/en/pitches/checkout", "/ar/account"])("not on %s", (pathname) => {
    expect(hasOwnCountdown(pathname, [basket, order, pitch])).toBe(false);
  });
});
