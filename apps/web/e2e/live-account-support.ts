import { randomUUID } from "node:crypto";
import { expect, type APIResponse, type Locator, type Page } from "@playwright/test";

/*
 * Tests named live-* play against the real server instead of the mock:
 *   E2E_BASE_URL  a site built with NEXT_PUBLIC_API_MODE=live
 *   E2E_API_URL   its API, running in development with the sample data (mailbox, clock)
 * Without E2E_API_URL they are skipped.
 */
export const apiUrl = process.env.E2E_API_URL ?? "";
export const live = apiUrl !== "";

/** Made up for one run and never shown anywhere. */
export const password = `Live-${randomUUID().slice(0, 12)}1`;
export const newAddress = () => `fan-${randomUUID().slice(0, 8)}@maq3ad.test`;

const requestId = () => randomUUID().replace(/-/g, "");
const app = "/api/app/v1";

type Json = Record<string, unknown>;

/** A call with the page's own session. A refusal for calling too often is waited out. */
export async function call(page: Page, method: string, path: string, data?: Json): Promise<APIResponse> {
  for (let attempt = 0; ; attempt += 1) {
    const response = await page.request.fetch(path, {
      method,
      headers: { "X-Maq3ad-Client": "e2e/1" },
      ...(data ? { data } : {}),
    });
    if (response.status() !== 429 || attempt === 5) return response;
    const seconds = Number(response.headers()["retry-after"]) || 5;
    await new Promise((resolve) => setTimeout(resolve, Math.min(seconds, 60) * 1000 + 250));
  }
}

async function json<T>(page: Page, method: string, path: string, data?: Json): Promise<T> {
  const response = await call(page, method, `${app}${path}`, data);
  if (!response.ok()) throw new Error(`${method} ${path}: ${response.status()} ${await response.text()}`);
  return (response.status() === 204 ? undefined : await response.json()) as T;
}

export const becomeGuest = (page: Page) => json(page, "POST", "/auth/guest");

const acceptance = async (page: Page) => {
  const { legal } = await json<{ legal: { termsVersion: string; transferConsentRequired: boolean } }>(
    page,
    "GET",
    "/auth/session",
  );
  return {
    terms: true,
    termsVersion: legal.termsVersion,
    ...(legal.transferConsentRequired ? { dataTransfer: true } : {}),
  };
};

export async function becomeMember(page: Page, email: string, locale: "ar" | "en"): Promise<void> {
  await json(page, "POST", "/auth/register", {
    name: locale === "ar" ? "زائر تجريبي" : "Demo Visitor",
    email,
    password,
    locale,
    acceptance: await acceptance(page),
  });
}

const contact = { name: "Demo Visitor", phone: "+201000000000" };

/** How far a booking is taken. */
export type Until = "held" | "pendingPayment" | "confirmed";

const pay = (page: Page, payment: { id: string }) =>
  json(page, "POST", `/payments/${payment.id}/demo`, { outcome: "succeed", requestId: requestId() });

type MatchSummary = { id: string; slug: string; kickoffAt: string };

/** Two free seats of a match on sale. Another test may want the same ones: then the next two. */
export async function bookSeats(page: Page, until: Until): Promise<{ id: string; code: string; match: MatchSummary }> {
  const { items } = await json<{ items: MatchSummary[] }>(page, "GET", "/matches?status=onSale&pageSize=50");
  const match = items[Math.floor(Math.random() * items.length)];
  const map = await json<{ taken: string; seatCount: number }>(page, "GET", `/matches/${match.id}/seats`);
  const taken = Buffer.from(map.taken, "base64");
  const free = (seat: number) => seat < map.seatCount && ((taken[seat >> 3] >> (seat & 7)) & 1) === 0;
  let seat = Math.floor(Math.random() * (map.seatCount - 2));
  let totalMinor = 0;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    while (!free(seat) || !free(seat + 1)) seat = (seat + 2) % (map.seatCount - 2);
    const held = await call(page, "PUT", `${app}/matches/${match.id}/hold`, { seats: [seat, seat + 1] });
    if (held.ok()) {
      ({ totalMinor } = ((await held.json()) as { pricing: { totalMinor: number } }).pricing);
      break;
    }
    expect(held.status(), await held.text()).toBe(409);
    seat += 2;
  }
  if (until === "held") return { id: "", code: "", match };
  const order = await json<{ id: string; code: string; payment: { id: string } }>(page, "POST", "/ticket-orders", {
    matchId: match.id,
    requestId: requestId(),
    seats: [seat, seat + 1],
    totalMinor,
    contact,
    acceptance: await acceptance(page),
  });
  if (until === "confirmed") await pay(page, order.payment);
  return { id: order.id, code: order.code, match };
}

type Slot = { startsAt: string; status: string };
type PitchBooking = { id: string; code: string; startsAt: string; version: number; payment: { id: string } };

/** One free hour of a pitch, a few days ahead. */
export async function bookPitch(page: Page, until: Until, { daysAhead = 3 } = {}): Promise<PitchBooking> {
  const { items } = await json<{ items: { id: string }[] }>(page, "GET", "/pitches?pageSize=50");
  const pitches = [...items].sort(() => Math.random() - 0.5);
  for (const pitch of pitches) {
    const { days } = await json<{ days: { slots: Slot[] }[] }>(page, "GET", `/pitches/${pitch.id}/availability?days=14`);
    const slot = days.slice(daysAhead).flatMap((day) => day.slots).find((entry) => entry.status === "free");
    if (!slot) continue;
    const made = await call(page, "POST", `${app}/pitch-bookings`, {
      pitchId: pitch.id,
      startsAt: slot.startsAt,
      slots: 1,
      requestId: requestId(),
    });
    if (made.status() === 409) continue;
    if (!made.ok()) throw new Error(`pitch booking: ${made.status()} ${await made.text()}`);
    const held = (await made.json()) as PitchBooking;
    if (until === "held") return held;
    const booking = await json<PitchBooking>(page, "POST", `/pitch-bookings/${held.id}/checkout`, {
      contact,
      acceptance: await acceptance(page),
      requestId: requestId(),
    });
    if (until === "confirmed") await pay(page, booking.payment);
    return booking;
  }
  throw new Error("No pitch has a free hour.");
}

export const cancelPitch = (page: Page, id: string) =>
  json(page, "POST", `/pitch-bookings/${id}/cancel`, { requestId: requestId() });

type Mail = { kind: string; text: string; sentAt: string };

/** The site path, secret included, of the newest e-mail of one kind that holds such a link. */
export async function linkFromMail(page: Page, email: string, path: "verify-email" | "reset-password"): Promise<string> {
  let link = "";
  await expect
    .poll(async () => {
      const response = await page.request.get(`${apiUrl}/api/dev/mailbox?to=${encodeURIComponent(email)}`);
      const { items } = (await response.json()) as { items: Mail[] };
      const newest = [...items].sort((a, b) => b.sentAt.localeCompare(a.sentAt));
      link = newest.map((mail) => mail.text.match(new RegExp(`/(?:ar|en)/${path}#\\S+`))?.[0] ?? "").find(Boolean) ?? "";
      return link;
    })
    .not.toBe("");
  return link;
}

/**
 * Presses a button and waits for the answer it causes. The server allows few sign-ins and
 * the like in a minute, so a refusal for hurrying is waited out and the button pressed again.
 */
export async function press(button: Locator, path: string): Promise<number> {
  const page = button.page();
  for (let attempt = 0; ; attempt += 1) {
    const [response] = await Promise.all([
      page.waitForResponse((answer) => answer.request().method() !== "GET" && new URL(answer.url()).pathname === `${app}${path}`),
      button.click(),
    ]);
    if (response.status() !== 429 || attempt === 3) return response.status();
    const seconds = Number(response.headers()["retry-after"]) || 5;
    await page.waitForTimeout(Math.min(seconds, 60) * 1000 + 250);
  }
}
