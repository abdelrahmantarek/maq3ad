import { expect as baseExpect, test as base, type Locator, type Page } from "@playwright/test";

/**
 * The browser tests play against the site in mock mode (NEXT_PUBLIC_API_MODE=mock), where
 * each test has its own bookings. The clock is fixed, so the same hours are always free.
 */
export type Lang = "ar" | "en";

/** Several browsers share one machine with other work: patience, not a hidden failure. */
export const expect = baseExpect.configure({ timeout: 12_000 });
export const test = base;
test.setTimeout(60_000);

/** Next keeps the page before this one in the document, hidden: only count what is seen. */
export const seen = (page: Page, selector: string): Locator => page.locator(selector).filter({ visible: true });

/** Wednesday 20 January 2027, 10:00 in Riyadh. */
export const now = "2027-01-20T10:00:00+03:00";
export const pitch = { slug: "nakheel-5", ar: "ملاعب النخيل", en: "Nakheel Pitches" };
export const weekday = "2027-01-24";

export const words = {
  ar: {
    book: "احجز هذا الوقت",
    toPayment: "تابع إلى الدفع التجريبي",
    pay: /^ادفع .*تجريبي/,
    decline: "جرّب حالة رفض الدفع",
    booked: "ملعبك محجوز",
    cancel: "إلغاء الحجز",
    cancelConfirm: "نعم، ألغِ الحجز",
    keep: "الاحتفاظ بالحجز",
    refund: "سيُرد إليك (تجريبيًا)",
  },
  en: {
    book: "Book this time",
    toPayment: "Continue to the demo payment",
    pay: /^Pay .*demo/,
    decline: "Try a declined payment",
    booked: "Your pitch is booked",
    cancel: "Cancel booking",
    cancelConfirm: "Yes, cancel it",
    keep: "Keep the booking",
    refund: "You get back (demo)",
  },
} as const;

export type StoredBooking = Record<string, unknown> & { id: string; status: string; startsAt: string };

/** What the mock server holds; the page under test reads it on its next request. */
export const stored = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("mq-mock:pitch-bookings") ?? "[]") as StoredBooking[]);

export const live = async (page: Page) =>
  (await stored(page)).filter((booking) => ["held", "pendingPayment", "confirmed"].includes(booking.status));

/** Changes the visitor's latest booking the way staff or time would. */
export async function editBooking(page: Page, change: Record<string, unknown>): Promise<void> {
  await page.evaluate((next) => {
    const key = "mq-mock:pitch-bookings";
    const [first, ...rest] = JSON.parse(localStorage.getItem(key) ?? "[]") as object[];
    localStorage.setItem(key, JSON.stringify([{ ...first, ...next }, ...rest]));
  }, change);
}

export async function setScenario(page: Page, scenario: Record<string, unknown>): Promise<void> {
  await page.evaluate((next) => localStorage.setItem("mq-mock:pitch-scenario", JSON.stringify(next)), scenario);
}

export async function openPitch(page: Page, lang: Lang, day = weekday): Promise<void> {
  await page.clock.install({ time: new Date(now) });
  await page.goto(`/${lang}/pitches/${pitch.slug}?day=${day}`);
  await expect(seen(page, "[data-slot]").first()).toBeVisible();
}

/** The first `count` free hours in a row of the day on screen, as their start instants. */
export async function freeRun(page: Page, count: number, accept: (startsAt: string) => boolean = () => true): Promise<string[]> {
  const slots = await seen(page, "[data-slot]").evaluateAll((nodes) =>
    nodes.map((node) => ({ at: node.getAttribute("data-slot") ?? "", status: node.getAttribute("data-status") })),
  );
  const hour = 3_600_000;
  for (let i = 0; i + count <= slots.length; i++) {
    const run = slots.slice(i, i + count);
    const joined = run.every(({ at, status }, n) => status === "free" && Date.parse(at) === Date.parse(run[0]!.at) + n * hour);
    if (joined && accept(run[0]!.at)) return run.map(({ at }) => at);
  }
  throw new Error(`No ${count} free hours in a row on this day.`);
}

export const slot = (page: Page, startsAt: string) => seen(page, `[data-slot="${startsAt}"]`);

/** Presses the nth day of the strip the way a visitor does. */
export async function pickDay(page: Page, index: number): Promise<void> {
  await seen(page, "[data-day]").nth(index).click();
}

export async function choose(page: Page, hours: string[]): Promise<void> {
  for (const hour of hours) await slot(page, hour).click();
  for (const hour of hours) await expect(slot(page, hour)).toHaveAttribute("aria-pressed", "true");
}

export const bookButton = (page: Page, lang: Lang) => page.getByRole("button", { name: words[lang].book });

/** From an open pitch page to the checkout page with a held booking; returns its hours. */
export async function hold(page: Page, lang: Lang, count = 1): Promise<string[]> {
  const hours = await freeRun(page, count);
  await choose(page, hours);
  await bookButton(page, lang).click();
  await page.waitForURL(`**/${lang}/checkout/pitch/*`);
  await expect(page.getByRole("button", { name: words[lang].toPayment })).toBeVisible();
  return hours;
}

export async function toPayment(page: Page, lang: Lang): Promise<void> {
  await seen(page, "input[name=terms]").check();
  await page.getByRole("button", { name: words[lang].toPayment }).click();
  await expect(payButton(page, lang)).toBeVisible();
}

/** How many play, on the checkout page: the button; its value is in the hidden select beside it. */
export const playersField = (page: Page): Locator => seen(page, ".mqc-root:has(select[name=players]) > button");

export const payButton = (page: Page, lang: Lang) => page.getByRole("button", { name: words[lang].pay });

/** A phone in Safari with its bars, where a script's focus() does not scroll the page. */
export async function likeSafariOnPhone(page: Page): Promise<void> {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.addInitScript(() => {
    const focus = HTMLElement.prototype.focus;
    HTMLElement.prototype.focus = function (options) {
      focus.call(this, { ...options, preventScroll: true });
    };
  });
}

/** On screen and not under the header or the bottom bar: a tap on its middle reaches it. */
export async function expectWithinReach(target: Locator): Promise<void> {
  const reached = () =>
    target.evaluate((node) => {
      const { x, y, width, height } = node.getBoundingClientRect();
      return node.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    });
  await expect.poll(reached).toBe(true);
}

/** The whole journey, up to the confirmed booking's own page. */
export async function bookPitch(page: Page, lang: Lang, count = 1): Promise<void> {
  await hold(page, lang, count);
  await toPayment(page, lang);
  await payButton(page, lang).click();
  await page.waitForURL(`**/${lang}/bookings/pitches/*`);
  await expect(page.getByRole("heading", { level: 1, name: words[lang].booked })).toBeVisible();
}

/** "1,417.50 Saudi riyals" or "١٬٤١٧٫٥٠ ريال سعودي" as halalas. */
export function minorOf(text: string): number {
  const latin = text
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
    .replace(/٫/g, ".")
    .replace(/[٬,]/g, "");
  return Math.round(Number(/\d+(\.\d+)?/.exec(latin)?.[0]) * 100);
}

/** What an Arabic page says, on screen or only to a screen reader, with a Latin comma or the like in it. */
export const latinPunctuation = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const said: string[] = [];
    for (const main of document.querySelectorAll("main")) {
      if (!main.checkVisibility()) continue;
      const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) said.push(walker.currentNode.nodeValue ?? "");
      for (const element of main.querySelectorAll("*"))
        for (const name of ["aria-label", "title", "alt", "placeholder"]) said.push(element.getAttribute(name) ?? "");
    }
    return said.filter((text) => /[,;?]/.test(text));
  });
