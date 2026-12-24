import { syncClock } from "@/lib/server-time";
import { ApiError, networkProblem, type Problem } from "./problem";

export type ApiSurface = "app" | "panel";

export type ApiInit = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  /** Language of localized error messages; defaults to the page language in the browser. */
  locale?: string;
  /** Sent as If-None-Match; a 304 then resolves to `null` from `apiConditional`. */
  etag?: string | null;
  /** Options passed through to fetch on the server (revalidate, tags). */
  next?: { revalidate?: number | false; tags?: string[] };
  cache?: RequestCache;
};

const isServer = typeof window === "undefined";

function baseUrl(): string {
  if (!isServer) return "/api/app/v1";
  return `${process.env.API_INTERNAL_URL ?? "http://127.0.0.1:5320"}/api/app/v1`;
}

function languageOf(init: ApiInit): string {
  if (init.locale) return init.locale;
  if (!isServer) return document.documentElement.lang || "ar";
  return "ar";
}

async function send(path: string, init: ApiInit): Promise<Response> {
  const method = init.method ?? "GET";
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Accept-Language": languageOf(init),
  };
  if (method !== "GET") headers["X-Maq3ad-Client"] = "web/1";
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  if (init.etag) headers["If-None-Match"] = init.etag;

  let response: Response;
  try {
    response = await fetch(`${baseUrl()}${path}`, {
      method,
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: init.signal,
      credentials: "same-origin",
      cache: init.cache,
      ...(init.next ? { next: init.next } : {}),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError(networkProblem());
  }
  if (response.ok || response.status === 304) return response;

  let problem: Problem;
  try {
    problem = (await response.json()) as Problem;
  } catch {
    problem = { status: response.status, code: "unexpected_response", message: "" };
  }
  throw new ApiError({ ...problem, status: response.status });
}

let preloadRead = false;

/**
 * When an answer was on its way, on the device's clock. The first one may be an answer the page
 * itself asked for, ahead of its code (the preload in app/[locale]/layout.tsx): taken for a new
 * one, it would set the site's clock back by all the time it lay waiting.
 */
function travelled(url: string, startedAt: number, endedAt: number): [number, number] {
  if (preloadRead) return [startedAt, endedAt];
  const entries = performance.getEntriesByName(url, "resource") as PerformanceResourceTiming[];
  const kept = entries.find((entry) => entry.initiatorType === "link");
  if (!kept?.requestStart || !kept.responseEnd) return [startedAt, endedAt];
  preloadRead = true;
  // Both ends are told as "so long before now": the two clocks of a browser may drift apart.
  const ago = (time: number) => Date.now() - (performance.now() - time);
  return [ago(kept.requestStart), ago(kept.responseEnd)];
}

/** Reads the body and corrects the site's clock when the answer says what time it is. */
async function read<T>(response: Response, startedAt: number, endedAt: number): Promise<T> {
  const body = (await response.json()) as T;
  if (!isServer && typeof body === "object" && body !== null && "serverTime" in body) {
    if (typeof body.serverTime === "string") syncClock(body.serverTime, ...travelled(response.url, startedAt, endedAt));
  }
  return body;
}

/** Calls the customer API. `path` is relative to /api/app/v1. Throws `ApiError`. */
export async function api<T>(path: string, init: ApiInit = {}): Promise<T> {
  // Only the browser keeps a clock; reading it during a prerender would be an error.
  const startedAt = isServer ? 0 : Date.now();
  const response = await send(path, init);
  if (response.status === 204) return undefined as T;
  // "Accepted" may come with nothing to read.
  if (response.status === 202 && (await response.clone().text()).trim() === "") return undefined as T;
  return read<T>(response, startedAt, isServer ? 0 : Date.now());
}

/** Like `api`, for endpoints that support ETags: `null` means "unchanged". */
export async function apiConditional<T>(
  path: string,
  init: ApiInit = {},
): Promise<{ data: T; etag: string | null } | null> {
  const startedAt = isServer ? 0 : Date.now();
  const response = await send(path, init);
  if (response.status === 304) return null;
  const data = await read<T>(response, startedAt, isServer ? 0 : Date.now());
  return { data, etag: response.headers.get("ETag") };
}

/**
 * One id per user intent (a click on "pay", "book", "cancel"): keep it and resend the
 * same value when retrying, so the server can tell a retry from a second request.
 */
export function newRequestId(): string {
  return crypto.randomUUID().replace(/-/g, "");
}
