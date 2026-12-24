import { afterEach, expect, it, vi } from "vitest";
import { httpTickets } from "./http";

afterEach(() => vi.unstubAllGlobals());

it("asks for the calendar file in the language of the page", async () => {
  expect(await httpTickets.calendarHref("o1", "ar")).toBe("/api/app/v1/me/schedule/match/o1.ics?lang=ar");
  expect(await httpTickets.calendarHref("o1", "en")).toBe("/api/app/v1/me/schedule/match/o1.ics?lang=en");
});

it("orders with the seats and the total that were on screen", async () => {
  const sent = vi.fn<typeof fetch>(async () => new Response("{}", { status: 201 }));
  vi.stubGlobal("fetch", sent);
  const order = {
    matchId: "m1",
    requestId: "request-1",
    seats: [4, 9],
    totalMinor: 84_000,
    contact: { name: "Someone", phone: "+201234567890" },
    acceptance: { terms: true, termsVersion: "1" } as const,
  };
  await httpTickets.createOrder(order);
  const [url, init] = sent.mock.calls[0]!;
  expect(url).toMatch(/\/api\/app\/v1\/ticket-orders$/);
  expect(JSON.parse(init!.body as string)).toEqual(order);
});
