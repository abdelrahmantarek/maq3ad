import { expect, test, type Locator, type Page } from "@playwright/test";
import enCommon from "../src/i18n/en/common";
import enTickets from "../src/i18n/en/tickets";
import { isPhone, memberOf, openPart, seed } from "./account-support";
import { hold, openPitch, words } from "./pitches-helpers";
import { keepButton, onCheckout, openMatch, payButton, tickSeats } from "./tickets-helpers";

/*
 * A field with a mistake in it is left by pressing the form's button. The message of that field
 * must not push the button away from under the finger: the press has to arrive, and what it
 * finds is the first mistake of the whole form. Leaving the field alone would never move the
 * focus there, so that is what tells a press that arrived from one that was lost.
 */
const real = { config: { demo: false } };
const main = (page: Page): Locator => page.locator("#main:visible");

/** Types a phone number that is too short, once the field takes real details. */
async function mistype(field: Locator): Promise<void> {
  await expect(field).toBeEditable();
  await field.fill("");
  await field.pressSequentially("123");
  await expect(field).toHaveValue("123");
}

/** A press where the button stands now, the way a hand does it: no second look, no retry. */
async function press(page: Page, button: Locator): Promise<void> {
  await button.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));
  // The page may still be arriving; from here on nothing but the press itself may move it.
  await button.click({ trial: true });
  const box = (await button.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  if (isPhone(page)) return page.touchscreen.tap(x, y);
  await page.mouse.move(x, y);
  await page.mouse.down();
  // Long enough for a message to be drawn between the two halves of the press.
  await page.waitForTimeout(80);
  await page.mouse.up();
}

test.describe("the first press on a form's button counts, right after a field with a mistake", () => {
  test("creating an account", async ({ page }) => {
    await seed(page, { user: null, ...real });
    await page.goto("/en/register");
    await mistype(main(page).getByLabel("Phone number"));
    await press(page, main(page).getByRole("button", { name: "Create account" }));
    await expect(main(page).getByLabel("Name")).toBeFocused();
    await expect(main(page).getByText("That number isn't valid")).toBeVisible();
  });

  test("changing the details", async ({ page }) => {
    await seed(page, { user: memberOf("en"), ...real });
    await page.goto("/en/account");
    await openPart(page, "My details");
    await main(page).getByLabel("Name").fill("");
    await mistype(main(page).getByLabel("Phone number"));
    await press(page, main(page).getByRole("button", { name: "Save changes" }));
    await expect(main(page).getByLabel("Name")).toBeFocused();
    await expect(main(page).getByText("That number isn't valid")).toBeVisible();
  });

  test("changing the password", async ({ page }) => {
    await seed(page, { user: memberOf("en"), ...real });
    await page.goto("/en/account");
    await openPart(page, "Password");
    await main(page).getByLabel("New password").pressSequentially("123");
    await press(page, main(page).getByRole("button", { name: "Change password" }));
    await expect(main(page).getByLabel("Current password")).toBeFocused();
  });

  test("booking a pitch", async ({ page }) => {
    await seed(page, { user: null, ...real });
    await openPitch(page, "en");
    await hold(page, "en");
    await mistype(main(page).getByLabel(enCommon.contact.phone));
    await press(page, main(page).getByRole("button", { name: words.en.toPayment }));
    await expect(main(page).locator("input[name=name]")).toBeFocused();
    await expect(main(page).getByText(enCommon.contact.phoneInvalid)).toBeVisible();
  });

  test("booking tickets", async ({ page }) => {
    test.setTimeout(90_000);
    await seed(page, { user: null, ...real });
    await tickSeats(page, "en", openMatch, 1);
    await keepButton(page, "en").click();
    await main(page).getByRole("link", { name: enTickets.list.checkout }).filter({ visible: true }).click();
    await onCheckout(page, "en");
    await mistype(main(page).getByLabel(enCommon.contact.phone));
    await press(page, payButton(page, "en"));
    await expect(main(page).locator("input[name=name]")).toBeFocused();
    await expect(main(page).getByText(enCommon.contact.phoneInvalid)).toBeVisible();
  });
});
