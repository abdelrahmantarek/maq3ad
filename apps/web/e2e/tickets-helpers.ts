import { expect, type Locator, type Page } from "@playwright/test";
import arCommon from "../src/i18n/ar/common";
import arMatches from "../src/i18n/ar/matches";
import arTickets from "../src/i18n/ar/tickets";
import enCommon from "../src/i18n/en/common";
import enMatches from "../src/i18n/en/matches";
import enTickets from "../src/i18n/en/tickets";

/* The site has to run with NEXT_PUBLIC_API_MODE=mock: these tests steer the pretend server. */

export type Lang = "ar" | "en";
export const texts = {
  ar: { common: arCommon, matches: arMatches, tickets: arTickets },
  en: { common: enCommon, matches: enMatches, tickets: enTickets },
};

/** On sale, days away: can be cancelled. */
export const openMatch = "oasis-falcons-marsa-stars";
/** On sale, less than 48 hours away: can no longer be cancelled. */
export const soonMatch = "harbour-waves-dune-tigers";

type Mock = {
  advance(ms: number): void;
  scenario(next: { takeNextHold?: number; dropNext?: string[]; latencyMs?: number }): void;
  take(slug: string, seats: number[]): void;
  reschedule(slug: string, kickoffAt: string, reason: string): void;
  cancelMatch(slug: string, reason: string): void;
};
declare global {
  interface Window {
    maq3adMock: Mock;
  }
}

/** Runs something on the pretend server's side of the page. */
export async function mock<A>(page: Page, run: (mock: Mock, arg: A) => void, arg?: A): Promise<void> {
  await page.waitForFunction(() => "maq3adMock" in window);
  await page.evaluate(`(${run.toString()})(window.maq3adMock, ${JSON.stringify(arg ?? null)})`);
}

/** The page being shown. Next keeps the one before it in the document, hidden. */
export const main = (page: Page): Locator => page.getByRole("main");
export const picker = (page: Page, part: string): Locator => main(page).locator(`.sm ${part}`);

/** Any text of the dictionary with its placeholders open, as something to look for. */
export function like(text: string): RegExp {
  const parts = text.split(/\{\w+\}/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(parts.join(".+"));
}

/** An amount in minor units, from Arabic or Latin digits; the price of one in "2 × EGP 1,260". */
export async function amount(price: Locator): Promise<number> {
  const text = ((await price.textContent()) ?? "")
    .replace(/^.*×/, "")
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/٫/g, ".")
    .replace(/[٬,](?=\d{3})/g, "")
    // The site writes the decimal point of Arabic amounts as a comma.
    .replace(/,/g, ".");
  const number = /\d+(\.\d+)?/.exec(text)?.[0];
  if (!number) throw new Error(`No amount in "${text}"`);
  return Math.round(Number(number) * 100);
}

export async function openStadium(page: Page, lang: Lang, slug = openMatch): Promise<void> {
  await page.goto(`/${lang}/matches/${slug}/seats`);
  await stadiumReady(page);
}

export async function stadiumReady(page: Page): Promise<void> {
  await expect(main(page).locator(".sm")).toHaveAttribute("data-scene", "ready", { timeout: 30_000 });
}

export const basketCount = (page: Page): Locator => picker(page, "[data-part=basketCount]");
const digits = (n: number, lang: Lang) => (lang === "ar" ? "٠١٢٣٤٥٦٧٨٩"[n] : String(n));

/** Lets the finder pick `seats` neighbours in the 3D stadium and keeps them. */
export async function keepBestSeats(page: Page, lang: Lang, seats = 1): Promise<void> {
  for (let i = 1; i < seats; i++) await picker(page, '[data-action=party][data-step="1"]').first().click();
  await picker(page, "[data-action=best-overall]").click();
  await picker(page, "[data-part=card] [data-action=toggle-seat]").click();
  await expect(basketCount(page)).toHaveText(digits(seats, lang)!);
}

/** From the 3D stadium to the checkout. */
export async function goToCheckout(page: Page, lang: Lang): Promise<void> {
  await picker(page, "[data-part=card] [data-action=checkout]").click();
  await onCheckout(page, lang);
}

export async function onCheckout(page: Page, lang: Lang): Promise<void> {
  await expect(page).toHaveURL(/\/checkout\/tickets\//);
  await expect(main(page).getByRole("heading", { level: 1 })).toHaveText(texts[lang].tickets.checkout.title);
  // The title is there while the page still loads; the amount to pay is not.
  await expect(payButton(page, lang)).toBeVisible();
}

export const payButton = (page: Page, lang: Lang): Locator =>
  main(page).getByRole("button", { name: like(texts[lang].common.pay.button) });
export const declineButton = (page: Page, lang: Lang): Locator =>
  main(page).getByRole("button", { name: texts[lang].common.pay.decline });

export async function acceptTerms(page: Page): Promise<void> {
  await main(page).getByRole("checkbox").first().check();
}

/** The total of the price summary on the page. */
export const total = (page: Page, lang: Lang): Locator =>
  main(page)
    .locator("dl div")
    .filter({ has: page.getByText(texts[lang].common.price.total, { exact: true }) })
    .locator("dd")
    .first();

export async function onBooking(page: Page): Promise<string> {
  await expect(page).toHaveURL(/\/bookings\/tickets\/[\w-]+$/);
  return page.url().split("/").pop()!;
}

/** Seats kept, terms accepted and paid: a confirmed booking. */
export async function book(page: Page, lang: Lang, { slug = openMatch, seats = 1 } = {}): Promise<string> {
  await openStadium(page, lang, slug);
  await keepBestSeats(page, lang, seats);
  await goToCheckout(page, lang);
  await acceptTerms(page);
  await payButton(page, lang).click();
  return onBooking(page);
}

/** Orders the pretend server has, newest first. */
export async function orders(page: Page): Promise<{ id: string; status: string; seats: unknown[] }[]> {
  return page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) => name.includes("ticket-orders") || name.includes("ticketOrders"));
    return key ? JSON.parse(localStorage.getItem(key)!) : [];
  });
}

/** Collects what goes wrong in the page's script, to be checked at the end of a test. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}
