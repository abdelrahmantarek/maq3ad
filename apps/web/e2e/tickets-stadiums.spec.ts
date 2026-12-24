import { test } from "@playwright/test";
import {
  acceptTerms,
  expect,
  goToCheckout,
  keepBestSeats,
  keepButton,
  like,
  listBasket,
  main,
  onBooking,
  openStadium,
  payButton,
  picker,
  texts,
  watchErrors,
  type Lang,
} from "./tickets-helpers";
import { choose, nativeOf } from "./select";

/*
 * A match in the same stadium after its stands were laid out anew: straight stands with open
 * corners, an end for visiting supporters, and one category that is not on sale in this match.
 * The pretend season lists it nowhere, so that nobody else has to count with it.
 */
const slug = "plain-eagles-coast-cheetahs";
/** The mock's layout of it: blocks 107 (category 2, without a price) and 201 (visitors' end). */
const closedBlock = { index: 6, name: /107|١٠٧/ };
const awayBlock = { index: 24, name: /201|٢٠١/ };

test.describe.configure({ timeout: 90_000 });

for (const lang of ["ar", "en"] as Lang[]) {
  const t = texts[lang];

  test(`${lang}: seats of a rebuilt stadium are chosen in 3D and booked`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(`/${lang}/matches/${slug}`);
    // Three categories and, in a colour of none of them, what is not on sale.
    const plan = main(page).getByRole("img", { name: t.matches.detail.plan }).locator("path[fill]");
    await expect(plan).toHaveCount(4);
    await expect(plan.last()).toHaveAttribute("fill", "var(--mq-line-control)");

    await openStadium(page, lang, slug);
    await keepBestSeats(page, 2);
    await goToCheckout(page, lang);
    await acceptTerms(page);
    await payButton(page, lang).click();
    await onBooking(page);
    await expect(main(page).getByRole("article")).toHaveCount(2);
    expect(errors).toEqual([]);
  });

  test(`${lang}: a block that is not on sale says so and offers nothing`, async ({ page }) => {
    await openStadium(page, lang, slug);
    const card = picker(page, "[data-part=card]");
    // On a phone it is one of the round buttons over the picture.
    const best = picker(page, "[data-action=best-seat]").filter({ visible: true });
    const open = (block: { index: number }) =>
      picker(page, `[data-action=map-block][data-block="${block.index}"]`).dispatchEvent("click");
    await open(closedBlock);
    await expect(card).toContainText(closedBlock.name);
    await expect(card).toContainText({ ar: "غير معروض للبيع", en: "Not on sale" }[lang]);
    await expect(card.locator(".sm-price")).toHaveCount(0);
    await expect(best).toHaveCount(0);
    await open(awayBlock);
    await expect(card).toContainText(awayBlock.name);
    await expect(card).toContainText({ ar: "جمهور الضيف", en: "Visiting supporters" }[lang]);
    await expect(best).toBeEnabled();
  });

  test(`${lang}: the list knows the rebuilt stadium too`, async ({ page }) => {
    const { list } = t.tickets;
    await page.goto(`/${lang}/matches/${slug}/seats?view=list`);
    const categories = main(page).getByRole("radio");
    await expect(categories).toHaveCount(3, { timeout: 30_000 });
    await categories.last().focus();
    await page.keyboard.press("Space");
    const blocks = main(page).getByRole("combobox", { name: list.block, exact: true });
    const away = nativeOf(blocks).locator("option").filter({ hasText: like(list.awayOption) });
    await expect(away).toHaveCount(5);
    await choose(blocks, String(awayBlock.index));
    await choose(main(page).getByRole("combobox", { name: list.row, exact: true }), { index: 1 });
    const free = main(page).getByRole("group").getByRole("checkbox", { disabled: false }).first();
    await free.focus();
    await page.keyboard.press("Space");
    await keepButton(page, lang).click();
    await expect(listBasket(page, lang)).toHaveCount(1);
    await expect(listBasket(page, lang)).toContainText(awayBlock.name);
  });
}
