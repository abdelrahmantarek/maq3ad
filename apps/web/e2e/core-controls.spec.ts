import { expect, test, type Page } from "@playwright/test";
import ar from "../src/i18n/ar";
import en from "../src/i18n/en";
import { samples } from "../src/app/[locale]/ui-kit/samples";
import { expectNoSideScroll, isPhone, memberOf, openPart, seed } from "./account-support";
import { choose, nativeOf, openList, valuesOf } from "./select";

/* The site's own select and phone field, on the pages that use them. */

const texts = { ar, en };
type Lang = keyof typeof texts;

const filter = (page: Page, lang: Lang, name: "team" | "month") =>
  page.locator("#main:visible").getByRole("combobox", { name: texts[lang].matches.filters[name], exact: true });

/**
 * A page with a list of teams. A phone filters the matches in a sheet with every team in sight
 * (tickets-states.spec.ts), so there the list is the one of the page with all the parts.
 */
async function openTeams(page: Page, lang: Lang) {
  if (!isPhone(page)) {
    await page.goto(`/${lang}/matches`);
    return { name: texts[lang].matches.filters.team, field: filter(page, lang, "team") };
  }
  await page.goto(`/${lang}/ui-kit`);
  const name = samples[lang].team;
  return { name, field: page.locator("#main:visible").getByRole("combobox", { name }) };
}

/** What holds the open list: a panel under the field, or a sheet. */
const panel = (page: Page) => page.locator(".mqc-panel").filter({ visible: true });
const searchBox = (page: Page) => panel(page).getByRole("combobox");

/** How much of a one-line text is out of sight, in pixels. */
const hidden = (element: HTMLElement) => element.scrollWidth - element.clientWidth;
const widths = [360, 390, 768, 1024, 1440];

/** The phone field of a deployment that asks for real details. */
async function openPhone(page: Page, lang: Lang) {
  await seed(page, { config: { demo: false } });
  await page.goto(`/${lang}/register`);
  const main = page.locator("#main:visible");
  const number = main.getByLabel(texts[lang].auth.fields.phone);
  await expect(number).toBeEditable();
  return { number, country: main.locator(".mqc-phone").getByRole("button") };
}

test.describe("the select", () => {
  test("opens under its field on a wide screen and as a sheet on a phone", async ({ page }) => {
    for (const lang of ["ar", "en"] as const) {
      const { name, field } = await openTeams(page, lang);
      await field.scrollIntoViewIfNeeded();
      const before = (await field.boundingBox())!;
      await field.click();
      await openList(field);
      await expectNoSideScroll(page);
      const size = page.viewportSize()!;
      if (isPhone(page)) {
        const sheet = page.getByRole("dialog", { name });
        await expect
          .poll(async () => {
            const box = (await sheet.boundingBox())!;
            return [box.x, box.width, Math.round(box.y + box.height)];
          })
          .toEqual([0, size.width, size.height]);
        await sheet.getByRole("button", { name: texts[lang].common.actions.close }).click();
        await expect(sheet).toBeHidden();
      } else {
        await expect(page.getByRole("dialog")).toHaveCount(0);
        // The opening movement ends exactly along the field.
        await expect.poll(async () => Math.round((await panel(page).boundingBox())!.width)).toBe(Math.round(before.width));
        const box = (await panel(page).boundingBox())!;
        expect(Math.abs(box.x - before.x)).toBeLessThan(2);
        expect(box.y - (before.y + before.height)).toBeGreaterThan(0);
        expect(box.y - (before.y + before.height)).toBeLessThan(12);
      }
    }
  });

  test("opens upwards when there is no room below", async ({ page }) => {
    test.skip(isPhone(page), "A phone gets the sheet");
    await page.goto("/en/matches");
    const field = filter(page, "en", "team");
    const box = (await field.boundingBox())!;
    await page.setViewportSize({ width: 1280, height: Math.max(480, Math.ceil(box.y + box.height) + 20) });
    await field.click();
    await openList(field);
    await expect.poll(async () => {
      const list = (await panel(page).boundingBox())!;
      return list.y >= 0 && list.y + list.height <= box.y;
    }).toBe(true);
  });

  test("a choice changes the address, and a press outside changes nothing", async ({ page }) => {
    const { field } = await openTeams(page, "ar");
    await choose(field, { index: 1 });
    if (!isPhone(page)) await expect(page).toHaveURL(/[?&]team=/);
    const address = page.url();
    const chosen = await nativeOf(field).inputValue();

    await field.click();
    await openList(field);
    if (isPhone(page)) await page.touchscreen.tap(20, 20);
    else await page.locator("#main:visible h1").click();
    await expect(panel(page)).toHaveCount(0);
    await expect(field).toHaveAttribute("aria-expanded", "false");
    await expect(nativeOf(field)).toHaveValue(chosen);
    expect(page.url()).toBe(address);
  });

  test("follows the keyboard, and Escape gives it back without choosing", async ({ page }) => {
    // A short list: a long one opens with a search field, where Home and End move in the words.
    await page.goto("/en/ui-kit");
    const field = page.locator("#main:visible").getByRole("combobox", { name: samples.en.sport });
    await field.focus();
    await page.keyboard.press("Enter");
    const list = await openList(field);
    const active = list.locator("[data-active]");
    await expect(active).toHaveAttribute("data-index", "0");
    await page.keyboard.press("ArrowDown");
    await expect(active).toHaveAttribute("data-index", "1");
    await page.keyboard.press("End");
    const last = (await list.getByRole("option").count()) - 1;
    await expect(active).toHaveAttribute("data-index", String(last));
    // It does not go round.
    await page.keyboard.press("ArrowDown");
    await expect(active).toHaveAttribute("data-index", String(last));
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    await expect(field).toBeFocused();
    await expect(nativeOf(field)).toHaveValue(samples.en.sports[0]!);

    await page.keyboard.press("ArrowDown");
    await openList(field);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(nativeOf(field)).toHaveValue(samples.en.sports[1]!);
    await expect(field).toBeFocused();
  });

  test("the filters show the whole of what is chosen, at every width that has them", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 900 });
    await page.goto("/en/matches");
    // The longest name of a team.
    await choose(filter(page, "en", "team"), "plateau-knights");
    const month = filter(page, "en", "month");
    await choose(month, (await valuesOf(month))[0]!);
    for (const width of widths.filter((wide) => wide >= 768)) {
      await page.setViewportSize({ width, height: 900 });
      for (const name of ["team", "month"] as const) {
        expect(await filter(page, "en", name).locator(".mqc-value").evaluate(hidden), `${name} at ${width}`).toBeLessThanOrEqual(0);
      }
      await expectNoSideScroll(page);
    }
  });

  test("a long list is searched, whatever the spelling, and says when nothing matches", async ({ page }) => {
    const { field } = await openTeams(page, "ar");
    await field.click();
    const list = await openList(field);
    await searchBox(page).fill("لا فريق بهذا الاسم");
    await expect(panel(page).getByRole("status")).toHaveText(ar.common.ui.noResults);
    await expect(list).toBeHidden();
    // "صقور الواحة" as many people type it.
    await searchBox(page).fill("الواحه");
    await expect(list.getByRole("option")).toHaveText(["صقور الواحة"]);
    await searchBox(page).press("Enter");
    await expect(field).toHaveText("صقور الواحة");
    if (!isPhone(page)) await expect(page).toHaveURL(/[?&]team=oasis-falcons/);
  });
});

test.describe("the phone field", () => {
  test("its code comes only with the pages that have one", async ({ request }) => {
    /** Whether a script the page itself asks for holds the button of the countries. */
    const brings = async (path: string) => {
      const html = await (await request.get(path)).text();
      const scripts = [...new Set([...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((match) => match[1]!))];
      expect(scripts.length, path).toBeGreaterThan(0);
      const code = await Promise.all(scripts.map(async (src) => (await request.get(src)).text()));
      return code.some((text) => text.includes("mqc-country"));
    };
    expect(await brings("/ar/register")).toBe(true);
    for (const path of ["/ar", "/ar/matches", "/ar/pitches"]) expect(await brings(path), path).toBe(false);
  });

  test("lists every country, the two home ones first, and finds one by name or code", async ({ page }) => {
    for (const lang of ["ar", "en"] as const) {
      const { number, country } = await openPhone(page, lang);
      await expect(country).toHaveAccessibleName(/\+966$/);
      await country.click();
      const rows = panel(page).getByRole("option");
      await expect(rows).toHaveCount(245);
      await expect(rows.nth(0)).toHaveAttribute("data-value", "SA");
      await expect(rows.nth(1)).toHaveAttribute("data-value", "EG");
      await expectNoSideScroll(page);
      // Both languages work, whichever the page is in.
      for (const query of ["مصر", "egypt", "+20"]) {
        await searchBox(page).fill(query);
        await expect(rows).toHaveCount(1);
        await expect(rows).toHaveAttribute("data-value", "EG");
      }
      await rows.click();
      await expect(country).toHaveAccessibleName(/\+20$/);
      await expect(number).toBeFocused();
    }
  });

  test("a number that brings its own code changes the country", async ({ page }) => {
    const { number, country } = await openPhone(page, "en");
    await number.fill("+201000000000");
    await expect(country).toHaveAccessibleName("Country: Egypt +20");
    await expect(number).toHaveValue("1000000000");
    await number.fill("");
    await number.pressSequentially("+966501234567");
    await expect(country).toHaveAccessibleName("Country: Saudi Arabia +966");
    await expect(number).toHaveValue("501234567");
    await number.blur();
    await expect(number).toHaveValue("050 123 4567");
    await expect(number).not.toHaveAttribute("aria-invalid", "true");
  });

  test("a number left before the numbering plans arrive is still written properly", async ({ page }) => {
    let arrive = () => {};
    const waiting = new Promise<void>((resolve) => (arrive = resolve));
    let held = 0;
    await page.route(/\/_next\/static\/.*\.js(\?|$)/, async (route) => {
      const response = await route.fetch();
      if ((await response.text()).includes("country_calling_codes")) {
        held += 1;
        await waiting;
      }
      await route.fulfill({ response });
    });
    const { number } = await openPhone(page, "en");
    // The home countries need no plans at all.
    await number.fill("+966501234567");
    await number.blur();
    await expect(number).toHaveValue("050 123 4567");
    // Any other country waits for them, unless somebody is typing.
    await number.fill("+14165550123");
    await number.blur();
    await expect(number).toHaveValue("4165550123");
    expect(held).toBeGreaterThan(0);
    arrive();
    await expect(number).toHaveValue("(416) 555-0123");
    // The caret is where the box was left, at the end.
    await number.focus();
    await page.keyboard.press("Backspace");
    await expect(number).toHaveValue("(416) 555-012");
  });

  test("a saved number reads the same before the field is touched and after", async ({ page }) => {
    await seed(page, { user: { ...memberOf("ar"), phone: "+966551234567" }, config: { demo: false } });
    await page.goto("/ar/account");
    const number = page.locator("#main:visible .mqc-phone input");
    await openPart(page, ar.account.details.title);
    await expect(number).toHaveValue("055 123 4567");
    await number.focus();
    await expect(number).toHaveValue("055 123 4567");
    await number.blur();
    await expect(number).toHaveValue("055 123 4567");
  });

  test("a number that cannot be one is marked, until it is put right", async ({ page }) => {
    const { number } = await openPhone(page, "ar");
    await number.fill("050 123 45");
    await number.blur();
    await expect(number).toHaveAttribute("aria-invalid", "true");
    await expect(number).toHaveAccessibleDescription(ar.auth.problems.phoneInvalid);
    await number.fill("050 123 4567");
    await expect(number).not.toHaveAttribute("aria-invalid", "true");
  });

  test("an Egyptian mobile typed under the Saudi code is not taken for a Saudi number", async ({ page }) => {
    const { number } = await openPhone(page, "ar");
    for (const mobile of ["0100 123 4567", "0111 123 4567", "0122 123 4567", "0155 123 4567"]) {
      await number.fill(mobile);
      await number.blur();
      await expect(number).toHaveAttribute("aria-invalid", "true");
    }
  });

  test("shows a whole number beside another field, at every width", async ({ page }) => {
    await seed(page, { user: memberOf("en"), config: { demo: false } });
    await page.setViewportSize({ width: 320, height: 900 });
    await page.goto("/en/account");
    await openPart(page, "My details");
    const number = page.locator("#main:visible .mqc-phone input");
    await expect(number).toHaveValue("010 00000000");
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      expect(await number.evaluate(hidden), `at ${width}`).toBeLessThanOrEqual(0);
    }
  });

  test("shows a whole number on the narrowest phone with larger text", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    for (const lang of ["ar", "en"] as const) {
      const { number } = await openPhone(page, lang);
      await page.addStyleTag({ content: "html { font-size: 130% !important }" });
      await number.fill("050 123 4567");
      expect(await number.evaluate(hidden)).toBeLessThanOrEqual(0);
      await expectNoSideScroll(page);
    }
  });
});
