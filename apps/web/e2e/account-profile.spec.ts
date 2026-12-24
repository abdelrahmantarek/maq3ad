import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { guest, memberOf, memberPassword, openPart, seed } from "./account-support";
import { choose } from "./select";

/** The answer to what was just done is in view, clear of the bars, and the focus is on it. */
async function expectOnScreen(page: Page, name: string): Promise<void> {
  const title = page.getByRole("heading", { name });
  await expect(title).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(title).toBeInViewport({ ratio: 1 });
}

test("a member edits the details, and the language choice carries over to the site", async ({ page }) => {
  await seed(page, { user: memberOf("ar") });
  await page.goto("/ar/account");
  const main = page.locator("#main:visible");
  await openPart(page, "بياناتي");
  await expect(main.getByLabel("الاسم")).not.toBeEditable();
  await main.getByRole("button", { name: "احفظ التغييرات" }).click();
  await expect(main.getByText("لا توجد تغييرات لحفظها")).toBeVisible();
  await choose(main.getByLabel("اللغة المفضلة"), "en");
  await main.getByRole("button", { name: "احفظ التغييرات" }).click();
  await expect(page).toHaveURL(/\/en\/account$/);
  await expect(page.getByRole("heading", { level: 1, name: "My account" })).toBeVisible();
});

test("the password changes only with the current one", async ({ page }) => {
  await seed(page, { user: memberOf("en") });
  await page.goto("/en/account");
  const main = page.locator("#main:visible");
  await openPart(page, "Password");
  await main.getByLabel("Current password").fill("wrong-pass-1");
  await main.getByLabel("New password").fill("another-pass-2");
  await main.getByRole("button", { name: "Change password" }).click();
  const wrong = main.getByText("The current password is wrong.");
  await expect(wrong).toBeVisible();
  // It was about the password sent, not about the one being typed now.
  await main.getByLabel("New password").pressSequentially("3");
  await expect(wrong).toBeVisible();
  await main.getByLabel("Current password").pressSequentially("2");
  await expect(wrong).toHaveCount(0);
  await main.getByLabel("Current password").fill(memberPassword);
  await main.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Your password is changed")).toBeVisible();
  await expect(main.getByLabel("New password")).toHaveValue("");
});

test("a new password turns the calendar link off, and the page says so without a reload", async ({ page }) => {
  await seed(page, { user: memberOf("ar") });
  await page.goto("/ar/account");
  const main = page.locator("#main:visible");
  await openPart(page, "كلمة المرور");
  await openPart(page, "رابط الاشتراك في التقويم");
  await expect(main.getByText(/يوقف رابط التقويم.*فأنشئ رابطًا جديدًا بعدها/)).toBeVisible();
  await main.getByRole("button", { name: "أنشئ الرابط" }).click();
  const link = main.getByLabel("رابط الاشتراك");
  await expect(link).toHaveValue(/\.ics$/);
  const first = await link.inputValue();
  await expect(main.getByText(/الرابط مفعّل منذ/)).toBeVisible();

  await main.getByLabel("كلمة المرور الحالية").fill(memberPassword);
  await main.getByLabel("كلمة المرور الجديدة").fill("another-pass-2");
  await main.getByRole("button", { name: "غيّر كلمة المرور" }).click();
  await expect(page.getByText("تم تغيير كلمة المرور")).toBeVisible();
  await expect(main.getByText("لا يوجد رابط مفعّل.")).toBeVisible();
  // The address that was on screen no longer works: it must not be there to copy.
  await expect(link).toHaveCount(0);
  await expect(main.getByText("انتهت جلستك")).toHaveCount(0);

  await main.getByRole("button", { name: "أنشئ الرابط" }).click();
  await expect(link).toHaveValue(/\.ics$/);
  await expect(link).not.toHaveValue(first);
});

test("the marketing consent is given and withdrawn with one press each", async ({ page }) => {
  await seed(page, { user: memberOf("ar") });
  await page.goto("/ar/account");
  const box = page.locator("#main:visible").getByRole("checkbox", { name: /عروض وأخبار/ });
  await expect(box).not.toBeChecked();
  await box.check();
  await expect(page.getByText("حفظنا موافقتك على الرسائل التسويقية")).toBeVisible();
  await expect(page.getByText("لا نرسل أي رسائل الآن")).toBeVisible();
  await box.uncheck();
  await expect(page.getByText("أوقفنا الرسائل التسويقية")).toBeVisible();
  // Both decisions are on record, not just the last one.
  const record = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("mq-mock:consents") ?? "[]").map((row: { granted: boolean }) => row.granted),
  );
  expect(record).toEqual([true, false]);
});

test("everything stored about the person comes in one file", async ({ page }) => {
  await seed(page, { user: memberOf("en"), bookings: true });
  await page.goto("/en/account");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#main:visible").getByRole("button", { name: "Download my data" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("maq3ad-my-data.json");
  const data = JSON.parse(await readFile(await download.path(), "utf8"));
  expect(data.user.email).toBe("fan@example.com");
  expect(data.ticketOrders.length).toBeGreaterThan(0);
  expect(data.pitchBookings.length).toBeGreaterThan(0);
  expect(data).toHaveProperty("consents");
});

test("the calendar link is shown once, renewed after a warning and turned off", async ({ page }) => {
  await seed(page, { user: guest });
  await page.goto("/en/account");
  const main = page.locator("#main:visible");
  await openPart(page, "Calendar subscription link");
  await expect(main.getByText(/Anyone with this link can see your bookings/)).toBeVisible();
  await main.getByRole("button", { name: "Create the link" }).click();
  const link = main.getByLabel("Subscription link");
  await expect(link).toHaveValue(/^https?:\/\/.+\.ics$/);
  const first = await link.inputValue();
  await main.getByRole("button", { name: "Renew the link" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("The old link stops working right away");
  await dialog.getByRole("button", { name: "Renew the link" }).click();
  await expect(link).not.toHaveValue(first);

  await page.reload();
  await openPart(page, "Calendar subscription link");
  await expect(main.getByText(/Link active since/)).toBeVisible();
  await expect(main.getByLabel("Subscription link")).toHaveCount(0);
  await main.getByRole("button", { name: "Turn the link off" }).click();
  await expect(main.getByText("There is no active link.")).toBeVisible();
});

test("a member deletes the account after seeing what it cancels", async ({ page }) => {
  await seed(page, { user: memberOf("ar"), bookings: true });
  await page.goto("/ar/account");
  // The first answer brings the payment bar, which moves the page down once.
  await expect(page.locator("[data-pending-bar]")).toBeVisible();
  await page.locator("#main:visible").getByRole("button", { name: "احذف حسابي" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("ستُلغى هذه الحجوزات")).toBeVisible();
  await expect(dialog.getByRole("listitem").first()).toBeVisible();
  await expect(dialog.getByText("إجمالي المبالغ المستردة")).toBeVisible();
  await expect(dialog.getByText("يبقى بلا هوية")).toBeVisible();

  await dialog.getByRole("button", { name: "احذف نهائيًا" }).click();
  await expect(dialog.getByLabel("اكتب كلمة المرور للتأكيد")).toBeFocused();
  await dialog.getByLabel("اكتب كلمة المرور للتأكيد").fill("wrong-pass-1");
  await dialog.getByRole("button", { name: "احذف نهائيًا" }).click();
  await expect(dialog.getByText("كلمة المرور الحالية غير صحيحة.")).toBeVisible();
  await dialog.getByLabel("اكتب كلمة المرور للتأكيد").fill(memberPassword);
  await dialog.getByRole("button", { name: "احذف نهائيًا" }).click();
  await expectOnScreen(page, "تم الحذف");

  const left = await page.evaluate(() =>
    ["user", "accounts", "ticket-orders", "pitch-bookings"].map((key) => localStorage.getItem(`mq-mock:${key}`)),
  );
  expect(left).toEqual(["null", "[]", "[]", "[]"]);
});

test("a guest erases everything with one confirmation and no password", async ({ page }) => {
  await seed(page, { user: guest, bookings: true });
  await page.goto("/en/account");
  // The first answer brings the payment bar, which moves the page down once.
  await expect(page.locator("[data-pending-bar]")).toBeVisible();
  await page.locator("#main:visible").getByRole("button", { name: "Delete my data" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("listitem").first()).toBeVisible();
  await expect(dialog.getByRole("textbox")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Delete for good" }).click();
  await expectOnScreen(page, "Deleted");
  expect(await page.evaluate(() => localStorage.getItem("mq-mock:user"))).toBe("null");
});

test("a stranger is invited to sign in, and no session is made for the visit", async ({ page }) => {
  await seed(page, { user: null });
  await page.goto("/en/account");
  await expect(page.getByRole("heading", { name: "You're not signed in" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("mq-mock:user"))).toBe("null");
});
