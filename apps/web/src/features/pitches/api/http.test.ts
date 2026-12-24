import { afterEach, describe, expect, it, vi } from "vitest";
import { httpPitches } from "./http";

type Booked = { contact: { name: string; phone: string } | null; createdAt: string };

/** Answers each list by its path; a number is the status of a refusal. */
function serve(lists: Record<string, Booked[] | number>): void {
  vi.stubGlobal("fetch", async (url: string) => {
    const answer = Object.entries(lists).find(([path]) => url.includes(`${path}?`))?.[1] ?? 404;
    if (typeof answer === "number") return new Response(JSON.stringify({ code: "x", message: "x" }), { status: answer });
    return new Response(JSON.stringify({ items: answer, page: 1, pageSize: 5, total: answer.length }));
  });
}

const contact = (name: string) => ({ name, phone: "+201012345678" });

afterEach(() => vi.unstubAllGlobals());

describe("the contact of an earlier booking", () => {
  it("is the latest one, whether tickets or a pitch were booked", async () => {
    serve({
      "/pitch-bookings": [
        { contact: null, createdAt: "2027-01-20T12:00:00Z" },
        { contact: contact("Pitch"), createdAt: "2027-01-20T10:00:00Z" },
      ],
      "/ticket-orders": [{ contact: contact("Tickets"), createdAt: "2027-01-20T11:00:00Z" }],
    });
    await expect(httpPitches.previousContact()).resolves.toEqual(contact("Tickets"));
  });

  it("is still found when one of the lists cannot be read", async () => {
    serve({
      "/pitch-bookings": [{ contact: contact("Pitch"), createdAt: "2027-01-20T10:00:00Z" }],
      "/ticket-orders": 503,
    });
    await expect(httpPitches.previousContact()).resolves.toEqual(contact("Pitch"));
  });

  it("is null for a first booking", async () => {
    serve({ "/pitch-bookings": [{ contact: null, createdAt: "2027-01-20T10:00:00Z" }], "/ticket-orders": [] });
    await expect(httpPitches.previousContact()).resolves.toBeNull();
  });
});
