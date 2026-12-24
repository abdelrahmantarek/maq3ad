import { test } from "@playwright/test";
import {
  acceptTerms,
  amount,
  basketCount,
  expect,
  findBestSeats,
  goToCheckout,
  keepBestSeats,
  like,
  main,
  onBooking,
  onCheckout,
  openBasket,
  openList,
  openMatch,
  openStadium,
  payButton,
  picker,
  pickWithFinger,
  stadiumReady,
  texts,
  total,
  watchErrors,
  type Lang,
} from "./tickets-helpers";
import { chooseWithKeys, valuesOf } from "./select";

test.describe.configure({ timeout: 90_000 });

for (const lang of ["ar", "en"] as Lang[]) {
  const t = texts[lang];

  test(`${lang}: from the list of matches to tickets, with one total all the way`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(`/${lang}/matches`);
    await main(page).locator(`a[href$="/matches/${openMatch}"]`).first().click();
    await expect(main(page).getByRole("heading", { level: 1 })).toContainText(lang === "ar" ? "صقور الواحة" : "Oasis Falcons");
    await main(page).getByRole("link", { name: t.matches.detail.choose }).filter({ visible: true }).first().click();
    await stadiumReady(page);

    await keepBestSeats(page, 2);
    const each = await amount(picker(page, "[data-part=card] .sm-price"));
    await openBasket(page);
    const basket = await amount(picker(page, "[data-part=total]"));
    expect(basket).toBe(2 * each);
    await picker(page, "[data-part=drawer] [data-action=checkout]").click();

    await onCheckout(page, lang);
    expect(await amount(total(page, lang))).toBe(basket);
    expect(await amount(payButton(page, lang))).toBe(basket);
    await expect(main(page).locator("input[autocomplete^=cc-]")).toHaveCount(0);

    // Nothing is ticked for the visitor, and nothing is paid without it.
    const terms = main(page).getByRole("checkbox").first();
    await expect(terms).not.toBeChecked();
    await payButton(page, lang).click();
    await expect(main(page).getByText(t.common.consent.termsRequired)).toBeVisible();
    await expect(page).toHaveURL(/\/checkout\//);

    await terms.check();
    await payButton(page, lang).click();
    await onBooking(page);
    expect(await amount(total(page, lang))).toBe(basket);

    const tickets = main(page).getByRole("article");
    await expect(tickets).toHaveCount(2);
    for (const ticket of await tickets.all()) {
      const code = ticket.getByRole("img");
      await expect(code).toBeVisible();
      expect(await code.evaluate((img: HTMLImageElement) => img.decode().then(() => img.naturalWidth))).toBeGreaterThan(0);
    }
    // The file is in the language of the page, and leads back to it.
    const calendar = main(page).getByRole("link", { name: t.tickets.order.addToCalendar });
    await expect(calendar).toHaveAttribute("href", /BEGIN%3AVCALENDAR/);
    const file = decodeURIComponent((await calendar.getAttribute("href"))!).replaceAll("\r\n ", "");
    expect(file).toMatch(lang === "ar" ? /SUMMARY:صقور الواحة/ : /SUMMARY:Oasis Falcons/);
    expect(file).toContain(new URL(page.url()).pathname);
    expect(errors).toEqual([]);
  });

  test(`${lang}: seats from the list, with the keyboard alone`, async ({ page }) => {
    await page.goto(`/${lang}/matches/${openMatch}/seats?view=list`);
    const block = main(page).getByRole("combobox", { name: t.tickets.list.block, exact: true });
    const row = main(page).getByRole("combobox", { name: t.tickets.list.row, exact: true });
    await expect(block).toBeVisible({ timeout: 30_000 });
    for (const select of [block, row]) {
      await chooseWithKeys(select, (await valuesOf(select))[0]!);
    }
    const free = main(page).getByRole("group").getByRole("checkbox", { checked: false, disabled: false });
    await free.first().focus();
    await page.keyboard.press("Space");
    await free.first().focus();
    await page.keyboard.press("Space");
    const keep = main(page)
      .getByRole("button", { name: new RegExp(Object.values(t.tickets.list.hold).map((text) => like(text).source).join("|")) })
      .filter({ visible: true });
    await keep.focus();
    await page.keyboard.press("Enter");
    const basket = main(page).getByRole("complementary", { name: t.tickets.list.basket });
    await expect(basket.getByRole("listitem")).toHaveCount(2);

    // The stadium shows the same basket.
    await main(page).getByRole("button", { name: t.tickets.seats.as3d }).click();
    await stadiumReady(page);
    await expect(basketCount(page)).toHaveText("2");
    await openList(page);

    const next = main(page).getByRole("link", { name: t.tickets.list.checkout }).filter({ visible: true });
    await next.focus();
    await page.keyboard.press("Enter");
    await onCheckout(page, lang);
    await acceptTerms(page);
    await payButton(page, lang).focus();
    await page.keyboard.press("Enter");
    await onBooking(page);
    await expect(main(page).getByRole("article")).toHaveCount(2);
  });
}

test("seats are chosen with a finger: closer first, then seat by seat", async ({ page, isMobile }) => {
  test.skip(!isMobile, "touch only");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openStadium(page, "ar");
  await pickWithFinger(page, 2);
  const root = main(page).locator(".sm");
  await picker(page, "[data-action=see-view]").tap();
  await expect(root).toHaveAttribute("data-mode", "seat");
  await picker(page, "[data-part=card] [data-action=toggle-seat]").tap();
  await expect(basketCount(page)).toHaveText("2");
  const each = await amount(picker(page, "[data-part=card] .sm-price"));

  // One step back at a time: the view, the seats, their block, the stadium.
  await picker(page, "[data-part=card] [data-action=go-block]").tap();
  await expect(root).toHaveAttribute("data-mode", "block");
  await expect(picker(page, "[data-action=enter]")).toHaveCount(0);
  await page.goBack();
  await expect(picker(page, "[data-action=enter]")).toBeVisible();
  await page.goBack();
  await expect(root).toHaveAttribute("data-mode", "stadium");

  await openBasket(page);
  await picker(page, "[data-part=drawer] [data-action=checkout]").tap();
  await onCheckout(page, "ar");
  expect(await amount(total(page, "ar"))).toBe(2 * each);
});

test("the phone's bar goes back step by step, and leaves from the whole stadium", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the bar of a phone");
  await page.emulateMedia({ reducedMotion: "reduce" });
  // Opened directly: there is no page before this one.
  await openStadium(page, "ar");
  const root = main(page).locator(".sm");
  const back = page.locator('[data-page="inner"]').getByRole("link", { name: texts.ar.common.actions.back });
  await pickWithFinger(page, 1);
  await back.tap();
  await expect(picker(page, "[data-action=clear-selection]")).toHaveCount(0);
  await expect(root).toHaveAttribute("data-mode", "block");
  await back.tap();
  await expect(root).toHaveAttribute("data-mode", "stadium");
  await back.tap();
  await expect(page).toHaveURL(new RegExp(`/ar/matches/${openMatch}$`));
});

test("the seats of a paid booking are the visitor's own from then on", async ({ page }) => {
  await openStadium(page, "en");
  await keepBestSeats(page);
  const seat = await picker(page, "[data-part=card] h2").textContent();
  await goToCheckout(page, "en");
  await acceptTerms(page);
  await payButton(page, "en").click();
  await onBooking(page);
  await openStadium(page, "en");
  await expect(basketCount(page)).toHaveText("0");
  await findBestSeats(page);
  await expect(picker(page, "[data-part=card] h2")).not.toHaveText(seat!);
});
