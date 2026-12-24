import { test, type Page } from "@playwright/test";
import arCommon from "../src/i18n/ar/common";
import enCommon from "../src/i18n/en/common";
import enPitches from "../src/i18n/en/pitches";
import enTickets from "../src/i18n/en/tickets";
import { isPhone } from "./account-support";
import { bookPitch, openPitch } from "./pitches-helpers";
import { book, expect } from "./tickets-helpers";

type Shared = { title?: string; text?: string; files: { name: string; type: string; bytes: number }[] };

/** A device with a share sheet that takes pictures, and that answers as the person at it does. */
async function withShareSheet(page: Page, closed = false) {
  await page.addInitScript((closed) => {
    const shared: unknown[] = [];
    Object.assign(window, { shared });
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async ({ title, text, files = [] }: ShareData) => {
        shared.push({ title, text, files: files.map(({ name, type, size }) => ({ name, type, bytes: size })) });
        if (closed) throw new DOMException("Closed", "AbortError");
      },
    });
  }, closed);
}

const shared = (page: Page) => page.evaluate(() => (window as unknown as { shared: Shared[] }).shared);
const main = (page: Page) => page.getByRole("main").filter({ visible: true });
const shareButton = (page: Page, words = enCommon) => main(page).getByRole("button", { name: words.share.button, exact: true });

/** The check stands in the middle of the page, over the title, and is large. */
async function expectCheck(page: Page) {
  const check = main(page).locator(".done");
  await expect(check).toBeInViewport({ ratio: 1 });
  await expect(async () => {
    const [mark, title] = [(await check.boundingBox())!, (await main(page).getByRole("heading", { level: 1 }).boundingBox())!];
    expect(mark.width).toBeGreaterThanOrEqual(isPhone(page) ? 80 : 100);
    expect(mark.y + mark.height).toBeLessThan(title.y + 1);
    expect(Math.abs(mark.x + mark.width / 2 - (title.x + title.width / 2))).toBeLessThan(3);
  }).toPass();
}

test("tickets: a large check, the code and the way to share it, all on the first screen", async ({ page }) => {
  await withShareSheet(page);
  await book(page, "en", { seats: 2 });
  await expectCheck(page);
  const code = main(page).getByRole("article").first().getByRole("img");
  if (isPhone(page)) await expect(code).toBeInViewport({ ratio: 1 });
  await expect(shareButton(page)).toBeInViewport({ ratio: 1 });

  await shareButton(page).click();
  await expect.poll(async () => (await shared(page)).length).toBe(1);
  const [order] = await shared(page);
  expect(order!.title).toContain("Oasis Falcons");
  expect(order!.text).toContain(enTickets.order.code);
  expect(order!.text).toContain("/en/matches/");
  // Whoever holds a ticket's code can go in with it: the booking is told without them.
  expect(order!.text).not.toMatch(/TK-/);
  expect(order!.files).toEqual([{ name: expect.stringMatching(/^MQ-.*\.png$/), type: "image/png", bytes: expect.any(Number) }]);
  expect(order!.files[0]!.bytes).toBeGreaterThan(20_000);

  // One ticket goes to who will use it, from beside its large code.
  await main(page).getByRole("article").first().getByRole("button").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(enTickets.order.sendHint);
  await dialog.getByRole("button", { name: enTickets.order.send }).click();
  await expect.poll(async () => (await shared(page)).length).toBe(2);
  expect((await shared(page))[1]!.files[0]!.name).toMatch(/^TK-.*\.png$/);
});

test("a pitch: the same check, a code of its own and the way to share it", async ({ page }) => {
  await withShareSheet(page, true);
  await openPitch(page, "en");
  await bookPitch(page, "en");
  await expectCheck(page);
  const code = main(page).getByRole("img", { name: /^Booking code ML-/ });
  await expect(code).toBeVisible();
  if (isPhone(page)) await expect(code).toBeInViewport({ ratio: 1 });

  await shareButton(page).click();
  await expect.poll(async () => (await shared(page)).length).toBe(1);
  const [booking] = await shared(page);
  expect(booking!.text).toContain("/en/pitches/");
  expect(booking!.files[0]!.name).toMatch(/^ML-.*\.png$/);
  // Closing the sheet is no failure, and the button is ready again.
  await expect(shareButton(page)).not.toHaveAttribute("aria-busy", "true");
  await expect(page.getByText(enCommon.share.failed)).toHaveCount(0);

  // Later visits keep the code, without the celebration.
  await page.reload();
  await expect(main(page).getByRole("heading", { level: 1 })).toHaveText(enPitches.booking.confirmedTitle);
  await expect(code).toBeVisible();
  await expect(main(page).locator(".done")).toHaveCount(0);
});

test("without a share sheet the words are copied and the picture can be kept", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => Object.defineProperty(navigator, "share", { configurable: true, value: undefined }));
  await book(page, "ar");
  await shareButton(page, arCommon).click();
  await expect(page.getByText(arCommon.share.copied)).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("/ar/matches/");
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: arCommon.share.save }).click();
  expect((await saved).suggestedFilename()).toMatch(/^MQ-.*\.png$/);
});

test("with less motion the check is simply there", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await book(page, "en");
  await expectCheck(page);
  expect(await main(page).locator(".ripple, .burst").evaluateAll((all) => all.map((one) => getComputedStyle(one).opacity))).toEqual(
    Array(12).fill("0"),
  );
});
