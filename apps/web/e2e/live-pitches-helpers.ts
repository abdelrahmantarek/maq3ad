import { randomUUID } from "node:crypto";
import { request, type APIRequestContext, type Page } from "@playwright/test";
import { bookButton, choose, expect, payButton, seen, words, type Lang } from "./pitches-helpers";

/*
 * Tests named live-* play against the real server instead of the mock:
 *   E2E_BASE_URL       a site built with NEXT_PUBLIC_API_MODE=live
 *   E2E_API_URL        its API, running in development with the sample data
 *   MQ_STAFF_PASSWORD  of the sample administrator, for what staff do to a booking
 * Without E2E_API_URL they are skipped.
 */
export const apiUrl = process.env.E2E_API_URL ?? "";
export const live = apiUrl !== "";
export const staffPassword = process.env.MQ_STAFF_PASSWORD ?? "";

const client = { "X-Maq3ad-Client": "e2e/1" };
const app = "/api/app/v1";
const hour = 3_600_000;

export const requestId = () => randomUUID().replace(/-/g, "");

type Slot = { startsAt: string; status: string; totalMinor: number };
type Pitch = { id: string; slug: string; sport: string; name: Record<Lang, string> };
type Booking = {
  id: string;
  status: string;
  pitch: Pitch;
  startsAt: string;
  endsAt: string;
  slots: number;
  players: number | null;
  pricing: { totalMinor: number };
  payment: { status: string; attempts: number } | null;
  holdExpiresAt: string | null;
  paymentDueAt: string | null;
  cancelDeadlineAt: string;
  refundedMinor: number | null;
  serverTime: string;
};

/** A call with the cookies of `who`. A refusal for calling too often is waited out. */
export async function call<T>(who: APIRequestContext, method: string, path: string, data?: unknown): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const response = await who.fetch(`${app}${path}`, { method, headers: client, ...(data ? { data } : {}) });
    if (response.ok()) return (response.status() === 204 ? undefined : await response.json()) as T;
    if (response.status() !== 429 || attempt === 4) {
      throw new Error(`${method} ${path}: ${response.status()} ${await response.text()}`);
    }
    const seconds = Number(response.headers()["retry-after"]) || 5;
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000 + 250));
  }
}

export const allPitches = async (page: Page) =>
  (await call<{ items: Pitch[] }>(page.request, "GET", "/pitches?pageSize=100")).items;

export type FreeHours = { pitch: Pitch; day: string; hours: string[]; totalMinor: number };

/** Free hours in a row on one pitch, the first of them between `minHours` and `maxHours` from now. */
async function freeHoursOf(
  page: Page,
  pitch: Pitch,
  count: number,
  minHours: number,
  maxHours = Infinity,
): Promise<FreeHours[]> {
  const { serverTime } = await call<{ serverTime: string }>(page.request, "GET", "/auth/session");
  const from = new Date(serverTime).toISOString().slice(0, 10);
  const path = `/pitches/${pitch.id}/availability?from=${from}&days=14`;
  const { days } = await call<{ days: { date: string; slots: Slot[] }[] }>(page.request, "GET", path);
  const earliest = Date.parse(serverTime) + minHours * hour;
  const latest = Date.parse(serverTime) + maxHours * hour;
  return days.flatMap(({ date, slots }) =>
    slots.flatMap((first, i) => {
      const run = slots.slice(i, i + count);
      const start = Date.parse(first.startsAt);
      const joined = run.every((slot, n) => slot.status === "free" && Date.parse(slot.startsAt) === start + n * hour);
      if (run.length < count || !joined || start < earliest || start > latest) return [];
      const totalMinor = run.reduce((sum, slot) => sum + slot.totalMinor, 0);
      return [{ pitch, day: date, hours: run.map((slot) => slot.startsAt), totalMinor }];
    }),
  );
}

const any = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)]!;

/** Hours at random, because tests that run together must not want the same ones. */
export async function findFreeHours(page: Page, count: number, minHours = 48, maxHours?: number): Promise<FreeHours> {
  const pitches = await allPitches(page);
  for (let attempt = 0; attempt < 12; attempt++) {
    const found = await freeHoursOf(page, any(pitches), count, minHours, maxHours);
    if (found.length > 0) return any(found);
  }
  throw new Error("No free hours: start the server again with fresh sample data.");
}

/** Opens the pitch on the day of the hours and chooses them. */
export async function chooseHours(page: Page, lang: Lang, { pitch, day, hours }: FreeHours): Promise<void> {
  await page.goto(`/${lang}/pitches/${pitch.slug}?day=${day}`);
  await expect(seen(page, "[data-slot]").first()).toBeVisible();
  await choose(page, hours);
}

export const bookingId = (page: Page) => new URL(page.url()).pathname.split("/").pop()!;
export const bookingOf = (page: Page, id = bookingId(page)) =>
  call<Booking>(page.request, "GET", `/pitch-bookings/${id}`);

/** From free hours to the checkout page of a held booking. */
export async function holdHours(page: Page, lang: Lang, count = 1, minHours = 48, maxHours?: number): Promise<FreeHours> {
  const wanted = await findFreeHours(page, count, minHours, maxHours);
  await chooseHours(page, lang, wanted);
  await bookButton(page, lang).click();
  await page.waitForURL(`**/${lang}/checkout/pitch/*`);
  await expect(page.getByRole("button", { name: words[lang].toPayment })).toBeVisible();
  return wanted;
}

/** The form of a visitor nobody knows yet. A server in demo mode fills and locks it itself. */
export async function fillDetails(page: Page, lang: Lang): Promise<void> {
  const name = seen(page, "input[name=name]");
  if (await name.isEditable()) {
    await name.fill(lang === "ar" ? "زائر تجريبي" : "Demo Visitor");
    await seen(page, "input[name=phone]").fill("+201000000000");
  }
  await seen(page, "input[name=terms]").check();
  await page.getByRole("button", { name: words[lang].toPayment }).click();
  await expect(payButton(page, lang)).toBeVisible();
}

export async function payDemo(page: Page, lang: Lang): Promise<void> {
  await payButton(page, lang).click();
  await page.waitForURL(`**/${lang}/bookings/pitches/*`);
  await expect(page.getByRole("heading", { level: 1, name: words[lang].booked })).toBeVisible();
}

export async function bookHours(page: Page, lang: Lang, count = 1, minHours = 48, maxHours?: number): Promise<FreeHours> {
  const wanted = await holdHours(page, lang, count, minHours, maxHours);
  await fillDetails(page, lang);
  await payDemo(page, lang);
  return wanted;
}

/** Errors in the console and answers of the API that were refusals or failures. */
export function watch(page: Page): string[] {
  const bad: string[] = [];
  page.on("pageerror", (error) => bad.push(error.message));
  page.on("console", (message) => message.type() === "error" && bad.push(message.text()));
  page.on("response", (response) => {
    const { pathname } = new URL(response.url());
    if (response.status() >= 400) bad.push(`${response.request().method()} ${pathname} ${response.status()}`);
  });
  return bad;
}

/** Moves the server's clock ahead. Everybody on that server is affected until `resetClock`. */
export async function advanceClock(page: Page, seconds: number): Promise<void> {
  const data = { seconds: Math.ceil(seconds) };
  const response = await page.request.post(`${apiUrl}/api/dev/clock/advance`, { data, headers: client });
  expect(response.ok()).toBe(true);
}

export const secondsUntil = (instant: string, serverTime: string) =>
  (Date.parse(instant) - Date.parse(serverTime)) / 1000;

export async function resetClock(): Promise<void> {
  const context = await request.newContext();
  await context.delete(`${apiUrl}/api/dev/clock`, { headers: client });
  await context.dispose();
}

/** What an administrator does to a booking, with direct requests to the panel's API. */
export class Staff {
  private constructor(private readonly context: APIRequestContext) {}

  static async signIn(email = "admin@maq3ad.test"): Promise<Staff> {
    const staff = new Staff(await request.newContext({ extraHTTPHeaders: client }));
    await staff.send("POST", "/auth/login", { email, password: staffPassword });
    // A code is accepted once, so the one of a moment ago may have to be waited out.
    const { code, usableAt, serverTime } = await (await staff.context.get(`${apiUrl}/api/dev/totp?email=${email}`)).json();
    const wait = Math.max(0, Date.parse(usableAt) - Date.parse(serverTime)) + 200;
    await new Promise((resolve) => setTimeout(resolve, wait));
    await staff.send("POST", "/auth/2fa/verify", { code });
    return staff;
  }

  private async send<T>(method: string, path: string, data?: unknown): Promise<T> {
    const response = await this.context.fetch(`${apiUrl}/api/panel/v1${path}`, { method, ...(data ? { data } : {}) });
    if (!response.ok()) throw new Error(`${method} ${path}: ${response.status()} ${await response.text()}`);
    return (response.status() === 204 ? undefined : await response.json()) as T;
  }

  private async change(id: string, action: "move" | "cancel", body: Record<string, unknown>): Promise<void> {
    const { version } = await this.send<{ version: number }>("GET", `/pitch-bookings/${id}`);
    await this.send("POST", `/pitch-bookings/${id}/${action}`, { ...body, version, requestId: requestId() });
  }

  /** Moves the booking on the page to another free time of its pitch, and returns that time. */
  async move(page: Page, reason: string): Promise<string> {
    const booking = await bookingOf(page);
    const free = await freeHoursOf(page, booking.pitch, booking.slots, 24);
    const startsAt = any(free).hours[0]!;
    await this.change(booking.id, "move", { startsAt, reason });
    return startsAt;
  }

  /** Records that nobody came, which is possible from the start of the booking to a day after its end. */
  async noShow(page: Page): Promise<void> {
    const id = bookingId(page);
    const { version } = await this.send<{ version: number }>("GET", `/pitch-bookings/${id}`);
    await this.send("POST", `/pitch-bookings/${id}/no-show`, { version });
  }

  cancel = (page: Page, reason: string) => this.change(bookingId(page), "cancel", { reason });
  close = () => this.context.dispose();
}
