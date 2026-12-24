import { afterEach, describe, expect, it, vi } from "vitest";
import { httpAccount } from "@/features/account/api/http";
import { httpAuth } from "@/features/auth/api/http";
import { httpSchedule } from "./http";

type Call = { url: string; method: string; body: unknown };

function serve(status: number, body: unknown): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push({
      url: url.replace(/^https?:\/\/[^/]+/, ""),
      method: init.method ?? "GET",
      body: init.body ? JSON.parse(init.body as string) : undefined,
    });
    return new Response(body === undefined ? null : JSON.stringify(body), { status });
  });
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("calls to the real server", () => {
  it("asks for the schedule with the contract's parameters", async () => {
    const calls = serve(200, { items: [] });
    await httpSchedule.list({ from: "2026-12-26", to: "2027-01-29", scope: "all", pageSize: 100 });
    await httpSchedule.next();
    await httpSchedule.pending();
    expect(calls.map((call) => call.url)).toEqual([
      "/api/app/v1/me/schedule?from=2026-12-26&to=2027-01-29&scope=all&pageSize=100",
      "/api/app/v1/me/schedule/next",
      "/api/app/v1/me/schedule/pending",
    ]);
    expect(httpSchedule.fileHref("en", { kind: "pitch", id: "p1" })).toBe("/api/app/v1/me/schedule/pitch/p1.ics?lang=en");
    expect(httpSchedule.fileHref("ar")).toBe("/api/app/v1/me/schedule.ics?lang=ar");
  });

  it("asks the booking itself whether it was ever confirmed", async () => {
    const calls = serve(200, { confirmedAt: null });
    expect(await httpSchedule.confirmedAt({ kind: "pitch", id: "p1" })).toBeNull();
    await httpSchedule.confirmedAt({ kind: "match", id: "o1" });
    expect(calls.map((call) => call.url)).toEqual(["/api/app/v1/pitch-bookings/p1", "/api/app/v1/ticket-orders/o1"]);
  });

  it("treats an accepted request without a body as a success", async () => {
    const calls = serve(202, undefined);
    await expect(httpAuth.forgotPassword("fan@example.com")).resolves.toBeUndefined();
    await expect(httpAuth.resendVerification()).resolves.toBeUndefined();
    // The address travels in the body, never in the URL.
    expect(calls[0]).toEqual({
      url: "/api/app/v1/auth/password/forgot",
      method: "POST",
      body: { email: "fan@example.com" },
    });
  });

  it("deletes with an explicit confirmation", async () => {
    const calls = serve(204, undefined);
    await httpAccount.deleteAccount({});
    await httpAccount.deleteAccount({ password: "sample-pass-1" });
    expect(calls.map((call) => [call.method, call.body])).toEqual([
      ["DELETE", { confirm: "DELETE" }],
      ["DELETE", { confirm: "DELETE", password: "sample-pass-1" }],
    ]);
  });
});
