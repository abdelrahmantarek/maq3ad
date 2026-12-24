import type { Locator, Page } from "@playwright/test";
import { expect, minorOf, seen, test } from "./pitches-helpers";
import { choose } from "./select";

const cards = "main ul > li a[href*='/pitches/']";

/** The area and the type stand on the page of a wide screen, and in the sheet behind the filter button of a phone. */
async function inFilters(page: Page, act: (place: Locator) => Promise<void>): Promise<void> {
  const button = seen(page, "[data-filter-button]");
  if ((await button.count()) === 0) return act(page.getByRole("search"));
  await button.click();
  const sheet = page.getByRole("dialog");
  await act(sheet);
  await sheet.getByRole("button", { name: /^(عرض|Show)/ }).click();
  await expect(sheet).toHaveCount(0);
}

test("the list arrives ready made, with fee-included prices and noindex", async ({ request }) => {
  for (const [lang, name, note] of [
    ["ar", "ملاعب النخيل", "شامل رسوم الخدمة"],
    ["en", "Nakheel Pitches", "service fee included"],
  ] as const) {
    const html = await (await request.get(`/${lang}/pitches`)).text();
    expect(html).toContain(name);
    expect(html).toContain(note);
    expect(html).toMatch(/<meta name="robots" content="noindex/);
  }
});

test("filters narrow the list, live in the address and survive a reload", async ({ page }) => {
  await page.goto("/en/pitches");
  await expect(seen(page, cards)).toHaveCount(8);

  await page.getByText("Padel", { exact: true }).first().click();
  await expect(page).toHaveURL(/\?sport=padel$/);
  await expect(seen(page, cards)).toHaveCount(2);
  await inFilters(page, (place) => place.getByText("Indoor", { exact: true }).filter({ visible: true }).click());
  await expect(seen(page, cards)).toHaveCount(1);
  await expect(seen(page, cards)).toContainText("Zaytoun Padel");

  await page.reload();
  await expect(page).toHaveURL(/\?sport=padel&cover=indoor$/);
  await expect(seen(page, cards)).toHaveCount(1);
  await expect(page.getByRole("status").filter({ hasText: "1 pitch" })).toBeVisible();

  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page).toHaveURL(/\/en\/pitches$/);
  await expect(seen(page, cards)).toHaveCount(8);
});

test("a link to a filtered list shows which sport is chosen", async ({ page }) => {
  for (const lang of ["ar", "en"]) {
    await page.goto(`/${lang}/pitches?sport=basketball`);
    await expect(seen(page, cards)).toHaveCount(1);
    const chosen = page.locator("input[value=basketball]").locator("xpath=..");
    await expect(chosen).toBeInViewport({ ratio: 0.9 });
  }
});

test("a filtered list is still there after opening a pitch and going back", async ({ page }) => {
  await page.goto("/ar/pitches");
  await inFilters(page, async (place) => {
    const list = place.getByRole("combobox", { name: "المنطقة" });
    if (await list.isVisible()) await choose(list, { index: 1 });
    else await place.getByRole("group", { name: "المنطقة" }).getByRole("button").first().click();
  });
  await expect(page).toHaveURL(/\?area=/);
  const count = await seen(page, cards).count();
  expect(count).toBeLessThan(8);
  await seen(page, cards).first().click();
  await expect(page).toHaveURL(/\/ar\/pitches\/[a-z0-9-]+$/);
  await page.goBack();
  await expect(page).toHaveURL(/\?area=/);
  await expect(seen(page, cards)).toHaveCount(count);
});

test("the search forgives Arabic spelling and an empty result offers a way out", async ({ page }) => {
  await page.goto("/ar/pitches");
  const search = page.getByRole("searchbox");
  await search.fill("ملاعب الروضه");
  await expect(seen(page, cards)).toHaveCount(1);
  await expect(page).toHaveURL(/\?q=/);

  await search.fill("لا يوجد ملعب كهذا");
  await expect(page.getByRole("heading", { name: "لا يوجد ملعب بهذه الاختيارات" })).toBeVisible();
  await page.getByRole("main").getByRole("button", { name: "مسح التصفية" }).last().click();
  await expect(seen(page, cards)).toHaveCount(8);
  await expect(search).toHaveValue("");
});

test("the card's price is the lowest hour on the pitch's page", async ({ page }) => {
  await page.goto("/en/pitches");
  const card = seen(page, cards).filter({ hasText: "Nakheel Pitches" });
  const shown = minorOf(await card.locator("bdi").first().innerText());
  await card.click();
  await expect(seen(page, "[data-day]")).toHaveCount(14);
  // Within a week there is a Monday, an ordinary day with cheaper hours before the evening.
  await seen(page, "[data-day]").filter({ hasText: "Mon" }).first().click();
  const prices = await seen(page, "[data-status=free] bdi").allInnerTexts();
  expect(Math.min(...prices.map(minorOf))).toBe(shown);
});

test("a phone keeps the area and the type behind one button, which counts what is chosen", async ({ page, isMobile }) => {
  test.skip(!isMobile, "they stand on the page of a wide screen");
  await page.goto("/en/pitches");
  const button = seen(page, "[data-filter-button]");
  // The first pitch is on the first screen, whole.
  const card = (await seen(page, cards).first().boundingBox())!;
  expect(card.y + card.height).toBeLessThan(page.viewportSize()!.height - 56);

  await button.click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "Outdoor" }).click();
  await expect(sheet.getByRole("button", { name: "Outdoor" })).toHaveAttribute("aria-pressed", "true");
  const found = await seen(page, cards).count();
  await sheet.getByRole("button", { name: `Show ${found} pitches` }).click();
  await expect(sheet).toHaveCount(0);
  await expect(button).toBeFocused();
  await expect(button).toHaveText("1");
});
