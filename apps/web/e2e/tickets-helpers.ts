import { expect as playwrightExpect, type Locator, type Page } from "@playwright/test";
import blueCoral from "@maq3ad/seatmap/layouts/blue-coral.json" with { type: "json" };
import grandOasis from "@maq3ad/seatmap/layouts/grand-oasis.json" with { type: "json" };
import whiteSail from "@maq3ad/seatmap/layouts/white-sail.json" with { type: "json" };
import arCommon from "../src/i18n/ar/common";
import arMatches from "../src/i18n/ar/matches";
import arTickets from "../src/i18n/ar/tickets";
import enCommon from "../src/i18n/en/common";
import enMatches from "../src/i18n/en/matches";
import enTickets from "../src/i18n/en/tickets";
import { choose, valuesOf } from "./select";

/** Patient enough for a server and a browser that share a busy machine with other tests. */
export const expect = playwrightExpect.configure({ timeout: 15_000 });

/* What steers the pretend server needs a site built with NEXT_PUBLIC_API_MODE=mock. */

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
  basket(slug: string, change: (seats: number[]) => number[]): void;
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

/**
 * A tab for the pretend server's side alone. It is there once a page has asked about a
 * booking, which looking at seats does not do. Both tabs share what it remembers.
 */
export async function serverTab(page: Page): Promise<Page> {
  const tab = await page.context().newPage();
  await tab.goto("/en/bookings/tickets/none");
  await tab.waitForFunction(() => "maq3adMock" in window);
  return tab;
}

/** The page being shown. Next keeps the one before it in the document, hidden. */
export const main = (page: Page): Locator => page.getByRole("main");
export const picker = (page: Page, part: string): Locator => main(page).locator(`.sm ${part}`);

/** Any text of the dictionary with its placeholders open, as something to look for. */
export function like(text: string): RegExp {
  const parts = text.split(/\{\w+\}/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(parts.join(".+"));
}

/**
 * An amount in minor units, from Arabic or Latin digits; the price of one in "2 × 1,260 Saudi
 * riyals". The riyal's sign is a drawing: its name, for a screen reader, is all the text there is.
 */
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

/** A button of the picker that can be seen; the one on a sheet while that is open. */
const button = (page: Page, action: string): Locator => picker(page, `[data-action=${action}]`).filter({ visible: true }).last();

/** What a phone has on the sheet of options, and larger screens beside the stadium. */
async function openOptions(page: Page): Promise<void> {
  const more = picker(page, "[data-action=more]");
  if (await more.isVisible()) await more.click();
}

/** Shows the visitor the best `seats` neighbours. */
export async function findBestSeats(page: Page, seats = 1): Promise<void> {
  if (seats > 1 || !(await button(page, "best-overall").isVisible())) await openOptions(page);
  for (let i = 1; i < seats; i++) await picker(page, '[data-action=party][data-step="1"]').filter({ visible: true }).click();
  await button(page, "best-overall").click();
}

/** Lets the finder pick `seats` neighbours in the 3D stadium and keeps them. */
export async function keepBestSeats(page: Page, seats = 1): Promise<void> {
  await findBestSeats(page, seats);
  await picker(page, "[data-part=card] [data-action=toggle-seat]").click();
  await expect(basketCount(page)).toHaveText(String(seats));
}

/** The same seats as a list, from the stadium. */
export async function openList(page: Page): Promise<void> {
  await openOptions(page);
  await button(page, "tool").click();
}

/** The basket with its amounts: on a phone behind the bar, on larger screens always there. */
export async function openBasket(page: Page): Promise<void> {
  const summary = picker(page, "[data-part=basketBtn]");
  if (await summary.isVisible()) await summary.click();
  await expect(picker(page, "[data-part=drawer]")).toBeVisible();
}

/** One step back in the picker: with its own button, or on a phone the way every page goes back. */
export async function stepBack(page: Page): Promise<void> {
  const back = picker(page, "[data-part=backBtn]");
  if (await back.isVisible()) await back.click();
  else await page.goBack();
}

export async function backToStadium(page: Page): Promise<void> {
  const root = main(page).locator(".sm");
  while ((await root.getAttribute("data-mode")) !== "stadium") {
    const before = await page.evaluate(() => JSON.stringify(window.history.state));
    await stepBack(page);
    await expect.poll(() => page.evaluate(() => JSON.stringify(window.history.state))).not.toBe(before);
  }
}

/**
 * Chooses seats by touch: a tap on a stand, one that comes closer, then one for each seat.
 * Open the stadium with reduced motion, so that it stands still and the camera does not fly:
 * taps during a flight are left out on purpose. Each tap is judged by what it did, not by time.
 */
export async function pickWithFinger(page: Page, seats: number): Promise<void> {
  const box = (await main(page).locator(".sm-scene canvas").boundingBox())!;
  const tap = (x: number, y: number) => page.touchscreen.tap(box.x + box.width * x, box.y + box.height * y);
  const root = main(page).locator(".sm");
  // One seat is named in the title of the bar, several are listed below it.
  const picked = async () =>
    (await picker(page, ".sm-picks .sm-pick").count()) || (await picker(page, "[data-action=clear-selection]").count());
  const became = (check: () => Promise<boolean>) =>
    expect
      .poll(check, { timeout: 1500, intervals: [50, 100] })
      .toBe(true)
      .then(
        () => true,
        () => false,
      );

  // Held upright, the stadium is shown lengthwise: there are stands left of the pitch.
  for (const y of [0.5, 0.46, 0.54, 0.42, 0.58]) {
    await tap(0.2, y);
    if (await became(async () => (await root.getAttribute("data-mode")) === "block")) break;
  }
  await expect(root).toHaveAttribute("data-mode", "block");

  // The first tap in a block comes closer and picks nothing. Later ones may meet a seat that is
  // taken, so many places are tried, further apart than a chair is wide.
  await page.waitForTimeout(300);
  await tap(0.5, 0.42);
  await page.waitForTimeout(500);
  expect(await picked()).toBe(0);
  const spots = [0.42, 0.3, 0.54, 0.36, 0.48, 0.6].flatMap((y) =>
    [0.5, 0.24, 0.76, 0.37, 0.63, 0.12, 0.88].map((x) => [x, y] as const),
  );
  for (const [x, y] of spots) {
    const before = await picked();
    if (before >= seats) break;
    await tap(x, y);
    await became(async () => (await picked()) > before);
  }
  expect(await picked()).toBe(seats);
}

async function layoutOf(page: Page, slug: string) {
  const layouts = { "grand-oasis": grandOasis, "blue-coral": blueCoral, "white-sail": whiteSail };
  const { layoutKey } = await (await page.request.get(`/api/app/v1/matches/${slug}`)).json();
  return layouts[layoutKey as keyof typeof layouts];
}

export type Ticked = { seat: number; name: string };

/**
 * Opens the list and ticks the first free seats of a row, without keeping them. The row is
 * one in the middle of a stand, or any at random when others use the same match: that is on
 * the real server, whose matches are played in more than one stadium.
 */
export async function tickSeats(page: Page, lang: Lang, slug: string, seats: number, random = false): Promise<Ticked[]> {
  const { list, seatLine } = texts[lang].tickets;
  const layout = random ? await layoutOf(page, slug) : grandOasis;
  await page.goto(`/${lang}/matches/${slug}/seats?view=list`);
  const chosen: number[] = [];
  for (const name of [list.block, list.row]) {
    const select = main(page).getByRole("combobox", { name, exact: true });
    await expect(select).toBeVisible({ timeout: 30_000 });
    const values = await valuesOf(select);
    const value = values[Math.floor((random ? Math.random() : 0.5) * values.length)]!;
    await choose(select, value);
    chosen.push(Number(value));
  }
  const block = layout.blocks.find((item) => item.index === chosen[0])!;
  const row = block.rows.find(([number]) => number === chosen[1])!;
  const boxes = main(page).getByRole("group").getByRole("checkbox");
  const ticked: Ticked[] = [];
  for (let i = 0; i < row[2]! && ticked.length < seats; i++) {
    if (await boxes.nth(i).isDisabled()) continue;
    // The box itself is out of sight; people press the chair around it.
    await boxes.nth(i).focus();
    await page.keyboard.press("Space");
    await expect(boxes.nth(i)).toBeChecked();
    const values: Record<string, string> = { block: block.label, row: String(chosen[1]), number: String(i + 1) };
    ticked.push({ seat: row[1]! + i, name: seatLine.replace(/\{(\w+)\}/g, (_, key: string) => values[key]!) });
  }
  expect(ticked).toHaveLength(seats);
  return ticked;
}

/** The button of the list that keeps what is ticked. */
export const keepButton = (page: Page, lang: Lang): Locator =>
  main(page)
    .getByRole("button", { name: new RegExp(Object.values(texts[lang].tickets.list.hold).map((text) => like(text).source).join("|")) })
    .filter({ visible: true });

/** Seats in the basket beside the list. */
export const listBasket = (page: Page, lang: Lang): Locator =>
  main(page).getByRole("complementary", { name: texts[lang].tickets.list.basket }).getByRole("listitem");

/** From the 3D stadium to the checkout. */
export async function goToCheckout(page: Page, lang: Lang): Promise<void> {
  await button(page, "checkout").click();
  await onCheckout(page, lang);
}

export async function onCheckout(page: Page, lang: Lang): Promise<void> {
  await expect(page).toHaveURL(/\/checkout\/tickets\//);
  await expect(main(page).getByRole("heading", { level: 1 })).toHaveText(texts[lang].tickets.checkout.title);
  // The title is there while the page still loads; the amount to pay is not.
  await expect(payButton(page, lang)).toBeVisible();
}

export const payButton = (page: Page, lang: Lang): Locator =>
  main(page).getByRole("button", { name: like(texts[lang].common.confirm.button) });
export const declineButton = (page: Page, lang: Lang): Locator =>
  main(page).getByRole("button", { name: texts[lang].common.confirm.decline });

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
  await keepBestSeats(page, seats);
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
