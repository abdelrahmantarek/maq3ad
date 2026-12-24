import { expect, test, type Page } from "@playwright/test";
import en from "../src/i18n/en/common";
import schedule from "../src/i18n/en/schedule";
import { expectNoSideScroll, guest, isPhone, seed } from "./account-support";

/*
 * The bar with a page's main action. On a phone it has to be there, whole, from the moment the
 * page opens: it is the only way on that is always in reach.
 */
const pages = {
  "a pitch": { path: "/en/pitches/marsa-7", ready: "[data-slot]" },
  "a match": { path: "/en/matches/oasis-falcons-marsa-stars", ready: "[role=timer]" },
  "the list of seats": { path: "/en/matches/oasis-falcons-marsa-stars/seats?view=list", ready: "input[type=radio]" },
};
const unpaid = schedule.pendingBar.many.two.replace("{n}", "2");
const phones = [
  { width: 320, height: 640 },
  { width: 360, height: 740 },
  { width: 390, height: 844 },
];

/** The bar the pages share, or the one of the list of seats, which goes from edge to edge. */
const bar = (page: Page) =>
  page.locator("#main:visible").locator(".above-nav:visible, .sticky[class*='--mq-bottom-inset']:visible");

/** How far the bar reaches down behind the bottom navigation. */
async function hiddenPart(page: Page): Promise<number> {
  const nav = page.getByRole("navigation", { name: en.nav.main });
  const [box, below] = [await bar(page).boundingBox(), await nav.boundingBox()];
  return Math.round(box!.y + box!.height - below!.y);
}

/** How much of the page's own content is left under the bar once everything is scrolled past. */
const coveredAtTheEnd = (page: Page) =>
  bar(page).evaluate((node) => {
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
    const bottoms = [...node.closest("main")!.querySelectorAll("p, li, dl, h2, h3")]
      .filter((other) => !node.contains(other) && other.getClientRects().length > 0)
      .map((other) => other.getBoundingClientRect().bottom);
    return Math.round(Math.max(...bottoms) - node.getBoundingClientRect().top);
  });

for (const [name, { path, ready }] of Object.entries(pages)) {
  test(`the action of ${name} is whole above the phone's bar on opening the page`, async ({ page }) => {
    test.skip(!isPhone(page), "phones only");
    test.setTimeout(90_000);
    await seed(page, { user: guest, bookings: true });
    for (const size of phones) {
      await page.setViewportSize(size);
      await page.goto(path);
      await page.locator(`#main:visible ${ready}`).first().waitFor();
      await expect(page.locator("[data-pending-bar]")).toContainText(unpaid);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      // The two bars share a line of one pixel.
      await expect.poll(() => hiddenPart(page), `${size.width}, with unpaid bookings`).toBeLessThanOrEqual(1);
      await page.addStyleTag({ content: "[data-pending-bar] { display: none !important }" });
      await expect.poll(() => hiddenPart(page), `${size.width}`).toBeLessThanOrEqual(1);
      await page.addStyleTag({ content: "html { font-size: 130% !important }" });
      await expect.poll(() => hiddenPart(page), `${size.width}, larger text`).toBeLessThanOrEqual(1);
      await expectNoSideScroll(page);
      expect(await coveredAtTheEnd(page), `${size.width}, at the end`).toBeLessThanOrEqual(0);
    }
  });
}
