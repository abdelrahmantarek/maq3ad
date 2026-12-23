import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import accountAr from "../src/i18n/ar/account";
import authAr from "../src/i18n/ar/auth";
import scheduleAr from "../src/i18n/ar/schedule";
import accountEn from "../src/i18n/en/account";
import authEn from "../src/i18n/en/auth";
import scheduleEn from "../src/i18n/en/schedule";
import {
  becomeGuest,
  becomeMember,
  bookPitch,
  bookSeats,
  call,
  cancelPitch,
  linkFromMail,
  live,
  newAddress,
  password,
  press,
} from "./live-account-support";

/* The visitor's own things against the real server: Arabic on the phone, English on the desktop. */

test.skip(!live, "needs the real server: set E2E_API_URL");
// Waiting out the server's limits is part of the plan.
test.describe.configure({ timeout: 240_000 });

const words = {
  ar: { auth: authAr, account: accountAr, schedule: scheduleAr },
  en: { auth: authEn, account: accountEn, schedule: scheduleEn },
};

function setting(page: Page) {
  const phone = (page.viewportSize()?.width ?? 1280) < 768;
  const lang = phone ? "ar" : "en";
  // The router keeps the page before this one in the document, hidden.
  const main = page.locator("#main").filter({ visible: true });
  return { lang, main, ...words[lang] } as const;
}

/** Everything the server refused or broke, for a last look at the end of a journey. */
function refusals(page: Page): string[] {
  const seen: string[] = [];
  page.on("pageerror", (error) => seen.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400 && response.status() !== 429) {
      seen.push(`${response.status()} ${response.request().method()} ${new URL(response.url()).pathname}`);
    }
  });
  return seen;
}

test("a visitor's bookings stay with the new account, whose e-mail is confirmed", async ({ page }) => {
  const { lang, main, auth, account, schedule } = setting(page);
  const refused = refusals(page);
  const email = newAddress();
  await becomeGuest(page);
  const pitch = await bookPitch(page, "confirmed");

  await page.goto(`/${lang}/register`);
  await main.getByLabel(auth.fields.name).fill(lang === "ar" ? "زائر تجريبي" : "Demo Visitor");
  await main.getByLabel(auth.fields.email).fill(email);
  await main.getByLabel(auth.fields.password, { exact: true }).fill(password);
  for (const box of await main.getByRole("checkbox").all()) await expect(box).not.toBeChecked();
  await main.getByRole("checkbox").first().check();
  expect(await press(main.getByRole("button", { name: auth.register.submit }), "/auth/register")).toBe(200);
  await expect(page).toHaveURL(new RegExp(`/${lang}/account$`));
  await expect(main.getByText(account.email.unverified)).toBeVisible();

  await page.goto(await linkFromMail(page, email, "verify-email"));
  expect(await press(main.getByRole("button", { name: auth.verify.submit }), "/auth/email/verify")).toBe(204);
  // A used secret leaves the address bar.
  await expect(page).toHaveURL(new RegExp(`/${lang}/verify-email$`));
  await page.goto(`/${lang}/account`);
  await expect(main.getByText(account.email.verified, { exact: true })).toBeVisible();

  await page.goto(`/${lang}/bookings`);
  await expect(main.locator(`a[href$="/bookings/pitches/${pitch.id}"]`).first()).toBeVisible();
  await expect(main.getByText(schedule.bookings.next.title)).toBeVisible();
  expect(refused).toEqual([]);
});

test("signing in brings the visitor's bookings along; a new password ends the other sessions", async ({ page, browser }) => {
  const { lang, main, auth, schedule } = setting(page);
  const email = newAddress();
  await becomeMember(page, email, lang);
  await call(page, "POST", "/api/app/v1/auth/logout");
  await becomeGuest(page);
  const seats = await bookSeats(page, "confirmed");

  await page.goto(`/${lang}/login`);
  await main.getByLabel(auth.fields.email).fill(email);
  await main.getByLabel(auth.fields.password, { exact: true }).fill("not-this-one-1");
  const submit = main.getByRole("button", { name: auth.login.submit });
  expect(await press(submit, "/auth/login")).toBe(401);
  await expect(main.getByRole("alert").filter({ hasText: /\S/ })).toBeVisible();
  await main.getByLabel(auth.fields.password, { exact: true }).fill(password);
  expect(await press(submit, "/auth/login")).toBe(200);
  await expect(page).toHaveURL(new RegExp(`/${lang}/bookings$`));
  await expect(main.locator(`a[href$="/bookings/tickets/${seats.id}"]`).first()).toBeVisible();

  const elsewhere = await browser.newPage();
  await elsewhere.goto(`/${lang}/forgot-password`);
  const there = elsewhere.locator("#main").filter({ visible: true });
  await there.getByLabel(auth.fields.email).fill(email);
  expect(await press(there.getByRole("button", { name: auth.forgot.submit }), "/auth/password/forgot")).toBe(202);
  await elsewhere.goto(await linkFromMail(elsewhere, email, "reset-password"));
  await there.getByLabel(auth.fields.newPassword).fill(`${password}b`);
  expect(await press(there.getByRole("button", { name: auth.reset.submit }), "/auth/password/reset")).toBe(204);
  await elsewhere.close();

  // The first browser finds out with its next question and offers the way back.
  await main.getByRole("link", { name: schedule.bookings.toCalendar }).click();
  await expect(main.getByText(schedule.ended.title)).toBeVisible();
  await expect(main.getByRole("link", { name: schedule.ended.action })).toHaveAttribute("href", /\/login\?next=.*calendar/);
});

test("bookings and the calendar show what the server holds, in both kinds", async ({ page }) => {
  const { lang, main, schedule } = setting(page);
  const refused = refusals(page);
  await becomeGuest(page);
  const next = await bookPitch(page, "confirmed", { daysAhead: 1 });
  const cancelled = await bookPitch(page, "confirmed", { daysAhead: 3 });
  await cancelPitch(page, cancelled.id);
  const due = await bookPitch(page, "pendingPayment", { daysAhead: 4 });
  const basket = await bookSeats(page, "held");

  await page.goto(`/${lang}/bookings`);
  await expect(main.getByRole("heading", { name: schedule.bookings.pending.title })).toBeVisible();
  // A basket of seats has no booking page yet: it leads back to the seats.
  await expect(main.locator(`a[href$="/matches/${basket.match.slug}/seats"]`).first()).toBeVisible();
  await expect(main.locator(`a[href$="/bookings/pitches/${due.id}"], a[href*="${due.id}"]`).first()).toBeVisible();
  await expect(main.locator(`a[href$="/bookings/pitches/${next.id}"]`).first()).toBeVisible();
  await expect(main.locator(`a[href*="${cancelled.id}"]`)).toHaveCount(0);
  await main.getByText(schedule.bookings.tabs.past).click();
  await expect(main.locator(`a[href*="${cancelled.id}"]`).first()).toBeVisible();

  // The reminder follows the visitor to every other page.
  await page.goto(`/${lang}/calendar?view=list`);
  await expect(page.getByRole("complementary", { name: schedule.pendingBar.label })).toBeVisible();
  await expect(main.getByText(schedule.units.join).or(main.getByText(schedule.item.startsIn.split("{time}").join("").trim())).first()).toBeVisible();

  const { items } = await (await call(page, "GET", "/api/app/v1/me/schedule/pending")).json();
  const held = (items as { id: string; kind: string; code: string }[]).find((item) => item.kind === "match");
  await page.goto(`/${lang}/calendar?view=list&item=match:${held?.id}`);
  const panel = page.getByRole("dialog");
  await expect(panel.getByRole("link", { name: schedule.item.complete })).toBeVisible();
  // Seats that are only held have no reference to show.
  await expect(panel.getByText(schedule.item.code, { exact: true })).toHaveCount(0);
  await page.goto(`/${lang}/calendar?view=list`);

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    main.getByRole("link", { name: schedule.export.file }).click(),
  ]);
  const file = await readFile(await download.path(), "utf8");
  expect(file.match(/BEGIN:VEVENT/g)).toHaveLength(1);
  expect(/[\u0600-\u06ff]/.test(file.match(/SUMMARY:.*/)?.[0] ?? "")).toBe(lang === "ar");

  const link = main.getByLabel(schedule.feed.url);
  await main.getByRole("button", { name: schedule.feed.create }).click();
  await expect(link).toBeVisible();
  const first = await link.inputValue();
  // Asked for as a calendar app would, without any session.
  const open = async (address: string) => (await fetch(address)).status;
  expect(await open(first)).toBe(200);
  await main.getByRole("button", { name: schedule.feed.rotate }).click();
  await page.getByRole("dialog").getByRole("button", { name: schedule.feed.rotate }).click();
  await expect(link).not.toHaveValue(first);
  const second = await link.inputValue();
  expect([await open(first), await open(second)]).toEqual([404, 200]);
  await main.getByRole("button", { name: schedule.feed.stop }).click();
  await expect(main.getByText(schedule.feed.inactive)).toBeVisible();
  expect(await open(second)).toBe(404);

  await page.goto(`/${lang}`);
  await expect(page.getByText(schedule.home.title)).toBeVisible();
  expect(refused).toEqual([]);
});

test("the account is changed, downloaded and deleted without asking anybody", async ({ page }) => {
  const { lang, main, auth, account } = setting(page);
  await becomeMember(page, newAddress(), lang);
  await bookPitch(page, "confirmed");
  await page.goto(`/${lang}/account`);

  await main.getByLabel(auth.fields.phone).fill("+201000000001");
  expect(await press(main.getByRole("button", { name: account.details.save }), "/me")).toBe(200);
  const marketing = main.getByRole("checkbox");
  await marketing.check();
  await expect(main.getByText(account.marketing.on)).toBeVisible();
  // Withdrawn while the consent may still be on its way: the last press wins, and says so.
  await marketing.uncheck();
  await expect(page.getByText(account.marketing.turnedOff)).toBeVisible();
  await page.reload();
  await expect(main.getByLabel(auth.fields.phone)).toHaveValue(/100 ?000 ?0001$/);
  await expect(marketing).not.toBeChecked();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    main.getByRole("button", { name: account.data.action }).click(),
  ]);
  const data = JSON.parse(await readFile(await download.path(), "utf8")) as { pitchBookings: unknown[] };
  expect(data.pitchBookings).toHaveLength(1);

  await main.getByRole("button", { name: account.remove.action }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(account.remove.cancelsTitle)).toBeVisible();
  const confirm = dialog.getByRole("button", { name: account.remove.confirm });
  await dialog.getByLabel(account.remove.password).fill("not-this-one-1");
  expect(await press(confirm, "/me")).toBe(401);
  await expect(dialog.getByText(account.password.wrong)).toBeInViewport();
  await dialog.getByLabel(account.remove.password).fill(password);
  expect(await press(confirm, "/me")).toBe(204);
  await expect(main.getByText(account.remove.doneTitle, { exact: true })).toBeVisible();
  const session = await (await call(page, "GET", "/api/app/v1/auth/session")).json();
  expect(session.user).toBeNull();
});

test("a guest deletes everything with one confirmation", async ({ page }) => {
  const { lang, main, account } = setting(page);
  await becomeGuest(page);
  await bookPitch(page, "confirmed");
  await page.goto(`/${lang}/account`);
  await main.getByRole("button", { name: account.remove.actionGuest }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(account.remove.cancelsTitle)).toBeVisible();
  expect(await press(dialog.getByRole("button", { name: account.remove.confirm }), "/me")).toBe(204);
  await expect(main.getByText(account.remove.doneTitle, { exact: true })).toBeVisible();
});
