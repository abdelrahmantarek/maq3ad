import { randomUUID } from "node:crypto";
import { expect, request, type APIRequestContext, type Page } from "@playwright/test";
import { acceptTerms, basketCount, main, picker, type Lang } from "./tickets-helpers";

/*
 * Tests named live-* play against the real server instead of the mock:
 *   E2E_BASE_URL       a site built with NEXT_PUBLIC_API_MODE=live
 *   E2E_API_URL        its API, running in development with the sample data
 *   MQ_STAFF_PASSWORD  of the sample administrator, for what staff do to a match
 * Without E2E_API_URL they are skipped.
 */
export const apiUrl = process.env.E2E_API_URL ?? "";
export const live = apiUrl !== "";
export const staffPassword = process.env.MQ_STAFF_PASSWORD ?? "";

const day = 86_400_000;
const client = { "X-Maq3ad-Client": "e2e/1" };

export type LiveMatch = { id: string; slug: string; kickoffAt: string; salesStatus: string };

/** Matches of the season as the server tells them. */
export async function season(page: Page, query = ""): Promise<LiveMatch[]> {
  const response = await page.request.get(`/api/app/v1/matches?pageSize=50${query}`);
  expect(response.status()).toBe(200);
  return (await response.json()).items;
}

async function onSale(page: Page, fits: (msLeft: number) => boolean): Promise<LiveMatch[]> {
  const now = Date.parse((await (await page.request.get("/api/app/v1/auth/session")).json()).serverTime);
  return (await season(page)).filter(
    (match) => match.salesStatus === "onSale" && fits(Date.parse(match.kickoffAt) - now),
  );
}

/** On sale, but too close to kick-off to be cancelled. The sample data has one for its first days. */
export const matchSoon = async (page: Page) => (await onSale(page, (left) => left < 2 * day))[0];

/** On sale and far enough away to be cancelled. Tests that run together take different ones. */
export async function matchOnSale(page: Page, place: number): Promise<LiveMatch> {
  const open = await onSale(page, (left) => left > 4 * day);
  expect(open.length).toBeGreaterThan(0);
  return open[place % open.length]!;
}

/** Answers of the API that were refusals or failures, to be checked at the end of a test. */
export function watchApi(page: Page): string[] {
  const bad: string[] = [];
  page.on("response", (response) => {
    const { pathname } = new URL(response.url());
    if (response.status() >= 400) bad.push(`${response.request().method()} ${pathname} ${response.status()}`);
  });
  return bad;
}

/**
 * Lets the finder pick `seats` neighbours and keeps them. Another visitor may be faster to
 * get the best ones, which is said and leaves the next best: so it is tried again.
 */
export async function keepSeats(page: Page, lang: Lang, seats = 1): Promise<void> {
  for (let i = 1; i < seats; i++) await picker(page, '[data-action=party][data-step="1"]').first().click();
  const count = new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en").format(seats);
  for (let attempt = 0; attempt < 4; attempt++) {
    await picker(page, "[data-action=best-overall]").click();
    const answer = page.waitForResponse((r) => r.request().method() === "PUT" && r.url().endsWith("/hold"));
    await picker(page, "[data-part=card] [data-action=toggle-seat]").click();
    if ((await answer).ok()) break;
    while ((await main(page).locator(".sm").getAttribute("data-mode")) !== "stadium") {
      await picker(page, "[data-part=backBtn]").click();
    }
  }
  await expect(basketCount(page)).toHaveText(count);
}

/** The form of a visitor nobody knows yet. A server in demo mode fills and locks it itself. */
export async function fillCheckout(page: Page, lang: Lang): Promise<void> {
  const name = main(page).locator("input[autocomplete=name]");
  if (await name.isEditable()) {
    await name.fill(lang === "ar" ? "زائر تجريبي" : "Demo Visitor");
    await main(page).locator("input[type=tel]").fill("+201000000000");
  }
  await acceptTerms(page);
}

/** Moves the server's clock ahead. Everybody on that server is affected until `resetClock`. */
export async function advanceClock(page: Page, seconds: number): Promise<void> {
  const response = await page.request.post(`${apiUrl}/api/dev/clock/advance`, { data: { seconds }, headers: client });
  expect(response.ok()).toBe(true);
}

export async function resetClock(): Promise<void> {
  const context = await request.newContext();
  await context.delete(`${apiUrl}/api/dev/clock`, { headers: client });
  await context.dispose();
}

type PanelMatch = LiveMatch & { version: number };

/** What an administrator does to a match, with direct requests to the panel's API. */
export class Staff {
  private constructor(private readonly context: APIRequestContext) {}

  static async signIn(email = "admin@maq3ad.test"): Promise<Staff> {
    const context = await request.newContext({ extraHTTPHeaders: client });
    const staff = new Staff(context);
    await staff.send("POST", "/auth/login", { email, password: staffPassword });
    // A code is accepted once, so the one of a moment ago may have to be waited out.
    const { code, usableAt, serverTime } = await (await context.get(`${apiUrl}/api/dev/totp?email=${email}`)).json();
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, Date.parse(usableAt) - Date.parse(serverTime)) + 200));
    await staff.send("POST", "/auth/2fa/verify", { code });
    return staff;
  }

  async send<T>(method: string, path: string, data?: unknown): Promise<T> {
    const response = await this.context.fetch(`${apiUrl}/api/panel/v1${path}`, { method, ...(data ? { data } : {}) });
    if (!response.ok()) throw new Error(`${method} ${path}: ${response.status()} ${await response.text()}`);
    return (response.status() === 204 ? undefined : await response.json()) as T;
  }

  /** A match of the test's own, so that nobody else's booking is touched. */
  async createMatch(daysAhead: number): Promise<PanelMatch> {
    type Row = { id: string };
    const [teams, competitions, stadiums] = await Promise.all([
      this.send<Row[]>("GET", "/teams"),
      this.send<Row[]>("GET", "/competitions"),
      this.send<(Row & { categories: { id: number }[] })[]>("GET", "/stadiums"),
    ]);
    const stadium = stadiums[0]!;
    // An hour of the night at which no other match is played.
    const kickoff = new Date(Date.now() + daysAhead * day);
    kickoff.setUTCHours(1, Math.floor(Math.random() * 60), 0, 0);
    return this.send("POST", "/matches", {
      competitionId: competitions[0]!.id,
      homeTeamId: teams[0]!.id,
      awayTeamId: teams[1]!.id,
      stadiumId: stadium.id,
      kickoffAt: kickoff.toISOString(),
      prices: stadium.categories.map((category, i) => ({ categoryId: category.id, priceMinor: 40_000 - i * 5_000 })),
    });
  }

  async change(match: PanelMatch, next: Record<string, unknown>): Promise<PanelMatch> {
    const { version } = await this.send<PanelMatch>("GET", `/matches/${match.id}`);
    return this.send("PATCH", `/matches/${match.id}`, { ...next, version });
  }

  async callOff(match: PanelMatch, reason: string): Promise<void> {
    const { version } = await this.send<PanelMatch>("GET", `/matches/${match.id}`);
    await this.send("POST", `/matches/${match.id}/cancel`, { reason, version, requestId: randomUUID().replace(/-/g, "") });
  }

  close = () => this.context.dispose();
}
