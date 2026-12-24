import { expect, minorOf, seen, test } from "./pitches-helpers";
import { choose } from "./select";

const cards = "main ul > li a[href*='/pitches/']";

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
  await page.getByText("Indoor", { exact: true }).first().click();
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
  await choose(page.getByRole("combobox", { name: "المنطقة" }), { index: 1 });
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
