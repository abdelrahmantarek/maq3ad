import { expect, test } from "@playwright/test";
import { guest, memberOf, memberPassword, seed } from "./account-support";

test.describe("registering in a demo", () => {
  test("fills made-up details, keeps the real ones out and returns the visitor", async ({ page }) => {
    await seed(page, { user: guest, bookings: true });
    await page.goto("/ar/register?next=%2Far%2Fcalendar%3Fview%3Dlist");
    const main = page.locator("#main");
    await expect(main.getByText("لا تكتب بياناتك الحقيقية")).toBeVisible();

    // Name and phone are given and locked; both consents start empty.
    await expect(main.getByLabel("الاسم")).toHaveValue("زائر تجريبي");
    await expect(main.getByLabel("الاسم")).not.toBeEditable();
    await expect(main.getByLabel("رقم الهاتف")).not.toBeEditable();
    for (const box of await main.getByRole("checkbox").all()) await expect(box).not.toBeChecked();

    // Nothing typed yet: the first mistake gets the focus.
    await main.getByRole("button", { name: "إنشاء الحساب" }).click();
    await expect(main.getByLabel("البريد الإلكتروني")).toBeFocused();
    await expect(main.getByText("هذا الحقل مطلوب.").first()).toBeVisible();

    // A real-looking address is refused before anything is sent.
    await main.getByLabel("البريد الإلكتروني").fill("someone@mail.com");
    await main.getByLabel("كلمة المرور", { exact: true }).fill(memberPassword);
    await main.getByLabel("البريد الإلكتروني").blur();
    await expect(main.getByText(/example\.com فقط/).last()).toBeVisible();

    await main.getByRole("button", { name: "املأ ببيانات تجريبية" }).click();
    await expect(main.getByLabel("البريد الإلكتروني")).toHaveValue(/^demo-\w+@example\.com$/);
    await expect(main.getByLabel("كلمة المرور", { exact: true })).toHaveAttribute("type", "text");

    // The sample never ticks a consent: the terms still have to be accepted.
    await main.getByRole("button", { name: "إنشاء الحساب" }).click();
    const terms = main.getByRole("checkbox", { name: /أوافق على/ });
    await expect(terms).toBeFocused();
    await terms.check();
    await main.getByRole("button", { name: "إنشاء الحساب" }).click();

    await expect(page).toHaveURL(/\/ar\/calendar\?view=list$/);
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("mq-mock:user") ?? "null"));
    expect(stored).toMatchObject({ kind: "member", id: guest.id, name: "زائر تجريبي", marketingConsent: false });
  });

  test("answers a taken address without pointing at anybody", async ({ page }) => {
    await seed(page, { user: null });
    await page.addInitScript((row) => {
      if (!localStorage.getItem("mq-mock:accounts")) localStorage.setItem("mq-mock:accounts", JSON.stringify([row]));
    }, { user: memberOf("en"), salt: "x", digest: "x", parked: { ticketOrders: [], pitchBookings: [] } });
    await page.goto("/en/register");
    const main = page.locator("#main");
    await main.getByLabel("E-mail").fill("fan@example.com");
    await main.getByLabel("Password", { exact: true }).fill(memberPassword);
    await main.getByRole("checkbox", { name: /I accept/ }).check();
    await main.getByRole("button", { name: "Create account" }).click();
    const alert = main.getByRole("alert").filter({ hasText: "can't be created" });
    await expect(alert).toBeVisible();
    await expect(alert.getByRole("link", { name: "Forgotten your password?" })).toBeVisible();
  });

  test("a real deployment asks for a name, checks the phone and asks about the data's country", async ({ page }) => {
    await seed(page, {
      config: { demo: false, legal: { dataCountry: "DE", transferConsentRequired: true } },
    });
    await page.goto("/en/register");
    const main = page.locator("#main");
    await expect(main.getByLabel("Name")).toBeEditable();
    await expect(main.getByText("Please don't enter real details")).toHaveCount(0);
    await main.getByLabel("Name").fill("Demo Visitor");
    await main.getByLabel("E-mail").fill("someone@example.org");
    await main.getByLabel("Password", { exact: true }).fill(memberPassword);
    await main.getByLabel("Phone number").fill("123");
    await main.getByLabel("Phone number").blur();
    await expect(main.getByText(/Enter a valid number/)).toBeVisible();
    await main.getByLabel("Phone number").fill("0100 123 4567");
    await main.getByRole("checkbox", { name: /I accept/ }).check();
    await main.getByRole("button", { name: "Create account" }).click();
    const transfer = main.getByRole("checkbox", { name: /Germany/ });
    await expect(transfer).toBeFocused();
    await expect(transfer).not.toBeChecked();
    await transfer.check();
    await main.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/en\/account$/);
  });
});

test.describe("signing in and out", () => {
  test("says the same for a wrong password and an unknown address", async ({ page }) => {
    await seed(page, { user: memberOf("en") });
    await page.addInitScript(() => localStorage.setItem("mq-mock:user", "null"));
    await page.goto("/en/login");
    const main = page.locator("#main");
    const answers: string[] = [];
    for (const [email, password] of [
      ["fan@example.com", "wrong-pass-1"],
      ["nobody@example.com", "wrong-pass-1"],
    ] as const) {
      await main.getByLabel("E-mail").fill(email);
      await main.getByLabel("Password", { exact: true }).fill(password);
      await main.getByRole("button", { name: "Sign in" }).click();
      await expect(main.getByRole("alert").filter({ hasText: /\w/ })).toBeVisible();
      answers.push(await main.getByRole("alert").filter({ hasText: /\w/ }).innerText());
    }
    expect(answers[0]).toBe(answers[1]);
  });

  test("goes back to where the visitor was, and out again from the menu", async ({ page }) => {
    await seed(page, { user: memberOf("ar") });
    await page.goto("/ar/bookings");
    await page.locator("button[aria-controls=account-menu]").click();
    await expect(page.locator("#account-menu").getByText("fan@example.com")).toBeVisible();
    await page.locator("#account-menu").getByRole("button", { name: "تسجيل الخروج" }).click();
    await expect(page).toHaveURL(/\/ar$/);
    expect(await page.evaluate(() => localStorage.getItem("mq-mock:user"))).toBe("null");

    await page.goto("/ar/calendar");
    await page.locator("button[aria-controls=account-menu]").click();
    await page.locator("#account-menu").getByRole("link", { name: "دخول" }).click();
    const main = page.locator("#main:visible");
    await main.getByLabel("البريد الإلكتروني").fill("fan@example.com");
    await main.getByLabel("كلمة المرور", { exact: true }).fill(memberPassword);
    await main.getByRole("button", { name: "دخول", exact: true }).click();
    await expect(page).toHaveURL(/\/ar\/calendar$/);
  });

  test("never follows an address of another site", async ({ page }) => {
    await seed(page, { user: memberOf("en") });
    await page.goto(`/en/login?next=${encodeURIComponent("//evil.example/en/x")}`);
    await page.locator("#main").getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL(/\/en\/bookings$/);
  });
});

test.describe("links sent by e-mail", () => {
  test("a forgotten password is replaced, once", async ({ page }) => {
    await seed(page, { user: memberOf("en") });
    await page.addInitScript(() => {
      if (!localStorage.getItem("mq-e2e-out")) {
        localStorage.setItem("mq-e2e-out", "1");
        localStorage.setItem("mq-mock:user", "null");
      }
    });
    const main = page.locator("#main:visible");

    // An unknown address gets the same answer and no message.
    await page.goto("/en/forgot-password");
    await main.getByLabel("E-mail").fill("nobody@example.com");
    await main.getByRole("button", { name: "Send the link" }).click();
    await expect(main.getByText("Check your inbox")).toBeVisible();
    await expect(main.getByText("Demo mailbox")).toHaveCount(0);

    await main.getByRole("button", { name: "Try another address" }).click();
    await main.getByLabel("E-mail").fill("fan@example.com");
    await main.getByRole("button", { name: "Send the link" }).click();
    await expect(main.getByText("Check your inbox")).toBeVisible();
    const link = main.getByRole("link", { name: "Open the new password link" });
    const href = await link.getAttribute("href");
    // The secret stays behind "#": it never reaches a server log.
    expect(href).toMatch(/^\/en\/reset-password#userId=.+&token=.+/);
    await link.click();

    await main.getByLabel("New password").fill("short");
    await main.getByRole("button", { name: "Save password" }).click();
    await expect(main.getByText("shorter than 8")).toBeVisible();
    await main.getByLabel("New password").fill("another-pass-2");
    await main.getByRole("button", { name: "Save password" }).click();
    await expect(main.getByText("Password changed")).toBeVisible();
    await expect(page).toHaveURL(/\/en\/reset-password$/);

    await page.goto(href ?? "");
    await main.getByLabel("New password").fill("another-pass-3");
    await main.getByRole("button", { name: "Save password" }).click();
    await expect(main.getByText("This link doesn't work")).toBeVisible();

    await page.goto("/en/login");
    await main.getByLabel("E-mail").fill("fan@example.com");
    await main.getByLabel("Password", { exact: true }).fill("another-pass-2");
    await main.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/en\/bookings$/);
  });

  test("an address is confirmed by a press, not by opening the page", async ({ page }) => {
    await seed(page, { user: memberOf("ar") });
    await page.goto("/ar/account");
    const main = page.locator("#main:visible");
    await main.getByRole("button", { name: "أرسل رابط التأكيد" }).click();
    await main.getByRole("link", { name: "افتح رابط تأكيد البريد" }).click();
    await expect(page).toHaveURL(/\/ar\/verify-email#/);
    const verified = () => page.evaluate(() => JSON.parse(localStorage.getItem("mq-mock:user") ?? "{}").emailVerified);
    expect(await verified()).toBe(false);
    await main.getByRole("button", { name: "أكّد البريد" }).click();
    await expect(main.getByRole("link", { name: "إلى حسابي" })).toBeVisible();
    expect(await verified()).toBe(true);
  });
});
