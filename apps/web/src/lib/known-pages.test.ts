import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ask = vi.fn<(url: string) => Promise<Response>>();
let isMissingPage: typeof import("./known-pages").isMissingPage;

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubGlobal("fetch", ask);
  vi.stubEnv("NEXT_PUBLIC_API_MODE", "live");
  vi.stubEnv("API_INTERNAL_URL", "http://api.test");
  ask.mockReset().mockImplementation(async (url) => new Response(null, { status: url.endsWith("/known") ? 200 : 404 }));
  ({ isMissingPage } = await import("./known-pages"));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("a page about a match or a pitch", () => {
  it("is missing when the API does not know its slug, whatever the language", async () => {
    expect(await isMissingPage("/ar/matches/known")).toBe(false);
    expect(await isMissingPage("/en/matches/known/seats")).toBe(false);
    expect(await isMissingPage("/en/matches/nope/seats")).toBe(true);
    expect(await isMissingPage("/ar/pitches/nope")).toBe(true);
    expect(ask.mock.calls.map(([url]) => url)).toEqual([
      "http://api.test/api/app/v1/matches/known",
      "http://api.test/api/app/v1/matches/nope",
      "http://api.test/api/app/v1/pitches/nope",
    ]);
  });

  it("appears within seconds of being created", async () => {
    expect(await isMissingPage("/ar/matches/new")).toBe(true);
    ask.mockResolvedValue(new Response(null, { status: 200 }));
    expect(await isMissingPage("/ar/matches/new")).toBe(true);
    vi.advanceTimersByTime(5_001);
    expect(await isMissingPage("/ar/matches/new")).toBe(false);
  });

  it("is left to the page when the API fails, and nothing of that is remembered", async () => {
    ask.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect(await isMissingPage("/ar/matches/nope")).toBe(false);
    ask.mockResolvedValueOnce(new Response(null, { status: 503 }));
    expect(await isMissingPage("/ar/matches/nope")).toBe(false);
    expect(await isMissingPage("/ar/matches/nope")).toBe(true);
  });

  it("is never asked about for other pages, impossible slugs or the mock", async () => {
    expect(await isMissingPage("/ar/matches")).toBe(false);
    expect(await isMissingPage("/ar/checkout/tickets/nope")).toBe(false);
    expect(await isMissingPage("/ar/matches/%2e%2e%2fauth")).toBe(true);
    vi.stubEnv("NEXT_PUBLIC_API_MODE", "mock");
    expect(await isMissingPage("/ar/matches/nope")).toBe(false);
    expect(ask).not.toHaveBeenCalled();
  });
});
