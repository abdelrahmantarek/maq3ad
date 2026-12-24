import { afterEach, describe, expect, it, vi } from "vitest";
import { api, newRequestId } from "./client";
import { ApiError, isApiError } from "./problem";

describe("api", () => {
  afterEach(() => vi.unstubAllGlobals());
  const answerWith = (body: string | null, status: number) =>
    vi.stubGlobal("fetch", async () => new Response(body, { status }));

  it.each([
    [204, null],
    [202, null],
    [202, ""],
  ])("takes a %i without a body for what it is", async (status, body) => {
    answerWith(body, status);
    await expect(api("/anything", { method: "POST" })).resolves.toBeUndefined();
  });

  it("sets the clock by when a preloaded answer came, not by when it was read", async () => {
    const seconds = (count: number) => count * 1000;
    vi.stubGlobal("window", {});
    vi.stubGlobal("document", { documentElement: { lang: "ar" } });
    vi.resetModules();
    const inBrowser = await import("./client");
    const time = await import("@/lib/server-time");
    const now = performance.now();
    // Asked for five seconds ago and answered four seconds ago, by a server whose clock is right.
    vi.stubGlobal("performance", {
      now: () => now,
      getEntriesByName: () => [
        { initiatorType: "link", requestStart: now - seconds(5), responseEnd: now - seconds(4) },
      ],
    });
    answerWith(JSON.stringify({ serverTime: new Date(Date.now() - seconds(4.5)).toISOString() }), 200);
    await inBrowser.api("/auth/session");
    expect(Math.abs(time.serverNow() - Date.now())).toBeLessThan(200);
  });

  it("still reads the body of a 202 that has one", async () => {
    answerWith('{"queued":true}', 202);
    await expect(api("/anything", { method: "POST" })).resolves.toEqual({ queued: true });
  });

  it("does not take an empty 200 for an answer", async () => {
    answerWith("", 200);
    await expect(api("/anything")).rejects.toThrow();
  });
});

describe("api client helpers", () => {
  it("makes request ids the server accepts", () => {
    const id = newRequestId();
    expect(id).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(newRequestId()).not.toBe(id);
  });

  it("recognises a problem by its code", () => {
    const error = new ApiError({ status: 409, code: "seats_unavailable", message: "x", params: { seats: [4] } });
    expect(isApiError(error, "seats_unavailable")).toBe(true);
    expect(isApiError(error, "not_found")).toBe(false);
    expect(error.params.seats).toEqual([4]);
  });
});
