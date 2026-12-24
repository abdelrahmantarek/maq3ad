import { expect, test } from "@playwright/test";
import en from "../src/i18n/en/common";
import { expectNoSideScroll, guest, memberOf, memberPassword, openPart, seed } from "./account-support";

test.describe("registering in a demo", () => {
  test("fills made-up details, keeps the real ones out and returns the visitor", async ({ page }) => {
    await seed(page, { user: guest, bookings: true });
    await page.goto("/ar/register?next=%2Far%2Fcalendar%3Fview%3Dlist");
    const main = page.locator("#main");
    await expect(main.getByText("لا نطلب بياناتك الحقيقية")).toBeVisible();
    await expect(main.getByText("رقم الهاتف اختياري", { exact: false })).toBeVisible();

    // Name and phone are given and locked; both consents start empty.
    await expect(main.getByLabel("الاسم")).toHaveValue("زائر");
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

    await main.getByRole("button", { name: "املأ البريد وكلمة المرور" }).click();
    await expect(main.getByLabel("البريد الإلكتروني")).toHaveValue(/^visitor-\w+@example\.com$/);
    await expect(main.getByLabel("كلمة المرور", { exact: true })).toHaveAttribute("type", "text");
    // Said while the password can still be noted down.
    await expect(main.getByText(/احتفظ بهما.*غير متاحة/)).toBeVisible();

    // The sample never ticks a consent: the terms still have to be accepted.
    await main.getByRole("button", { name: "إنشاء الحساب" }).click();
    const terms = main.getByRole("checkbox", { name: /أوافق على/ });
    await expect(terms).toBeFocused();
    await terms.check();
    await main.getByRole("button", { name: "إنشاء الحساب" }).click();

    await expect(page).toHaveURL(/\/ar\/calendar\?view=list$/);
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("mq-mock:user") ?? "null"));
    expect(stored).toMatchObject({ kind: "member", id: guest.id, name: "زائر", marketingConsent: false });
  });

  for (const demo of [true, false]) {
    test(`answers a taken address without pointing at anybody (${demo ? "demo" : "real"})`, async ({ page }) => {
      await seed(page, { user: null, config: { demo } });
      await page.addInitScript((row) => {
        if (!localStorage.getItem("mq-mock:accounts")) localStorage.setItem("mq-mock:accounts", JSON.stringify([row]));
      }, { user: memberOf("en"), salt: "x", digest: "x", parked: { ticketOrders: [], pitchBookings: [] } });
      await page.goto("/en/register");
      const main = page.locator("#main");
      if (!demo) await main.getByLabel("Name").fill("Visitor");
      await main.getByLabel("E-mail").fill("fan@example.com");
      await main.getByLabel("Password", { exact: true }).fill(memberPassword);
      await main.getByRole("checkbox", { name: /I accept/ }).check();
      await main.getByRole("button", { name: "Create account" }).click();
      const alert = main.getByRole("alert").filter({ hasText: "can't be created" });
      await expect(alert).toBeVisible();
      await expect(alert.getByRole("link", { name: "Sign in" })).toBeVisible();
      // Only where a link can really arrive.
      await expect(alert.getByRole("link", { name: "Forgotten your password?" })).toHaveCount(demo ? 0 : 1);
      await expect(alert.getByText("use another address")).toHaveCount(demo ? 1 : 0);
    });
  }

  test("a real deployment asks for a name, checks the phone and asks about the data's country", async ({ page }) => {
    await seed(page, {
      config: { demo: false, legal: { dataCountry: "DE", transferConsentRequired: true } },
    });
    await page.goto("/en/register");
    const main = page.locator("#main");
    await expect(main.getByLabel("Name")).toBeEditable();
    await expect(main.getByText("Please don't enter real details")).toHaveCount(0);

    // Everything that is missing is said at once, down to both boxes; the focus is on the first.
    await main.getByRole("button", { name: "Create account" }).click();
    await expect(main.getByText("This field is required.")).toHaveCount(3);
    await expect(main.getByText(en.consent.termsRequired)).toBeVisible();
    await expect(main.getByText(en.consent.transferRequired)).toBeVisible();
    await expect(main.getByLabel("Name")).toBeFocused();
    await main.getByLabel("Name").fill("Visitor");
    await main.getByLabel("E-mail").fill("someone@example.org");
    await main.getByLabel("Password", { exact: true }).fill(memberPassword);
    await main.getByLabel("Phone number").fill("123");
    await main.getByLabel("Phone number").blur();
    await expect(main.getByText("That number isn't valid")).toBeVisible();
    await main.getByLabel("Phone number").fill("050 123 4567");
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

  test("the button that shows the password is large enough for a finger", async ({ page }) => {
    await seed(page, { user: null });
    for (const path of ["/ar/login", "/ar/register"]) {
      await page.goto(path);
      const main = page.locator("#main:visible");
      const field = main.getByLabel("كلمة المرور", { exact: true });
      const button = main.getByRole("button", { name: "إظهار كلمة المرور" });
      const box = await button.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
      await field.fill(memberPassword);
      // At its very edge, far from the icon.
      await button.click({ position: { x: 22, y: 1 } });
      await expect(field).toHaveAttribute("type", "text");
    }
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
    await seed(page, { user: memberOf("en"), config: { demo: false } });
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
    await expect(main.getByText("Mailbox")).toHaveCount(0);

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

  test("a new password ends the session of this browser and its calendar link", async ({ page }) => {
    await seed(page, { user: memberOf("en"), config: { demo: false } });
    await page.goto("/en/account");
    const main = page.locator("#main:visible");
    await openPart(page, "Calendar subscription link");
    await main.getByRole("button", { name: "Create the link" }).click();
    await expect(main.getByLabel("Subscription link")).toBeVisible();
    await page.goto("/en/forgot-password");
    await main.getByLabel("E-mail").fill("fan@example.com");
    await main.getByRole("button", { name: "Send the link" }).click();
    await main.getByRole("link", { name: "Open the new password link" }).click();
    await expect(main.getByText("turns your calendar link off")).toBeVisible();
    await main.getByLabel("New password").fill("another-pass-2");
    await main.getByRole("button", { name: "Save password" }).click();
    await expect(main.getByText("Password changed")).toBeVisible();

    // The site knows at once: it asks for the new password instead of saying "You're signed in".
    await main.getByRole("link", { name: "Sign in" }).click();
    await main.getByLabel("E-mail").fill("fan@example.com");
    await main.getByLabel("Password", { exact: true }).fill("another-pass-2");
    await main.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/en\/bookings$/);
    await page.goto("/en/account");
    await openPart(page, "Calendar subscription link");
    await expect(main.getByText("There is no active link.")).toBeVisible();
  });

  test("an address is confirmed by a press, not by opening the page", async ({ page }) => {
    await seed(page, { user: memberOf("ar"), config: { demo: false } });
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

/* No provider sends the e-mail of a demo: nothing on the site may promise or wait for one. */
const demoWords = {
  ar: {
    forgot: "نسيت كلمة المرور؟",
    noMail: "استعادة كلمة المرور بالبريد غير متاحة الآن.",
    startOver: "أنشئ حسابًا جديدًا",
    promises: /أرسل|سنرسل|راجع بريدك|اطلب رابطًا/,
    badLink: "الرابط غير صالح",
    noOther: /غير متاح الآن، فلن يصلك رابط آخر/,
    unconfirmed: "تأكيد البريد غير متاح الآن.",
    newPassword: "كلمة المرور الجديدة",
    save: "احفظ كلمة المرور",
    changed: "تم تغيير كلمة المرور",
  },
  en: {
    forgot: "Forgotten your password?",
    noMail: "Resetting a password by e-mail isn't available at the moment.",
    startOver: "Create a new account",
    promises: /send the|we'll send|check your inbox|ask for a new/i,
    badLink: "This link doesn't work",
    noOther: /isn't available at the moment, so there won't be another one/,
    unconfirmed: "Confirming an address isn't available at the moment.",
    newPassword: "New password",
    save: "Save password",
    changed: "Password changed",
  },
} as const;

for (const lang of ["ar", "en"] as const) {
  const words = demoWords[lang];
  test.describe(`a demo sends no e-mail (${lang})`, () => {
    test("says that a password can't come back, and offers a new account", async ({ page }) => {
      await seed(page, { user: null });
      const main = page.locator("#main:visible");
      await page.goto(`/${lang}/login?next=%2F${lang}%2Fcalendar`);
      await main.getByRole("link", { name: words.forgot }).click();
      await expect(page).toHaveURL(new RegExp(`/${lang}/forgot-password`));
      await expect(main.getByText(words.noMail)).toBeVisible();
      await expect(main.getByText(words.promises)).toHaveCount(0);
      await expect(main.getByRole("textbox")).toHaveCount(0);
      await expectNoSideScroll(page);
      // The page to return to is not lost on the way.
      const startOver = main.getByRole("link", { name: words.startOver });
      await expect(startOver).toHaveAttribute("href", new RegExp(`^/${lang}/register\\?next=.*calendar`));
      await startOver.click();
      await expect(page).toHaveURL(new RegExp(`/${lang}/register\\?next=`));
    });

    test("keeps links that still exist working, and promises no other", async ({ page }) => {
      const member = memberOf(lang);
      await seed(page, { user: member });
      await page.addInitScript((userId) => {
        if (localStorage.getItem("mq-mock:mailbox")) return;
        const expiresAt = new Date(Date.now() + 3_600_000).toISOString();
        const row = { id: "old", kind: "resetPassword", path: "", at: expiresAt, userId, token: "old-link", expiresAt, used: false };
        localStorage.setItem("mq-mock:mailbox", JSON.stringify([row]));
      }, member.id);
      const main = page.locator("#main:visible");
      const link = `/reset-password#userId=${member.id}&token=old-link`;
      await page.goto(`/${lang}${link}`);
      await main.getByLabel(words.newPassword).fill("another-pass-2");
      await main.getByRole("button", { name: words.save }).click();
      await expect(main.getByText(words.changed)).toBeVisible();

      for (const path of ["/reset-password", "/verify-email"]) {
        await page.goto(`/${lang}${path}`);
        await expect(main.getByText(words.badLink)).toBeVisible();
        await expect(main.getByText(words.noOther)).toBeVisible();
        await expect(main.getByText(words.promises)).toHaveCount(0);
      }
    });

    test("does not offer to confirm the address", async ({ page }) => {
      await seed(page, { user: memberOf(lang) });
      await page.goto(`/${lang}/account`);
      const main = page.locator("#main:visible");
      await expect(main.getByText(words.unconfirmed)).toBeVisible();
      await expect(main.getByText(words.promises)).toHaveCount(0);
    });
  });
}

test.describe("a button pressed straight from a field", () => {
  test("gets its click although leaving the field puts a message above it", async ({ page }) => {
    await seed(page, { user: null, config: { demo: false } });
    await page.goto("/en/register");
    const main = page.locator("#main");
    // The field right above the button: a message under one further up scrolls the page instead.
    await main.getByLabel("Password", { exact: true }).fill("abc");
    const button = main.getByRole("button", { name: "Create account" });
    await button.scrollIntoViewIfNeeded();
    const box = await button.boundingBox();
    if (!box) throw new Error("The button is not on the page.");

    // A press as a hand makes it: the field is left on the way down, the click comes on the way up.
    // Near the button's upper edge, where the height of one line of text is enough to lose it.
    await page.mouse.move(box.x + box.width / 2, box.y + 6);
    await page.mouse.down();
    await page.mouse.up();

    // Only the button's own check asks for the name, which was never touched.
    await expect(main.getByLabel("Name")).toBeFocused();
    await expect(main.getByLabel("Password", { exact: true })).toHaveAttribute("aria-invalid", "true");
  });
});
