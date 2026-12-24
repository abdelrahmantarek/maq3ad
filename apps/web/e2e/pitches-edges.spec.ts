import {
  bookButton,
  bookPitch,
  choose,
  editBooking,
  expect,
  expectWithinReach,
  freeRun,
  hold,
  latinPunctuation,
  likeSafariOnPhone,
  live,
  openPitch,
  payButton,
  pitch,
  playersField,
  seen,
  setScenario,
  slot,
  stored,
  test,
  toPayment,
  words,
} from "./pitches-helpers";
import en from "../src/i18n/en/common";
import { seed } from "./account-support";
import { choose as chooseOption, nativeOf } from "./select";
import type { Page } from "@playwright/test";

test.describe("holding a time", () => {
  test("someone else was faster: a clear message over the updated hours", async ({ page }) => {
    await openPitch(page, "ar");
    const [hour] = await freeRun(page, 1);
    await choose(page, [hour!]);
    await setScenario(page, { takeNextHold: true });
    await bookButton(page, "ar").click();
    await expect(page.getByRole("alert").filter({ hasText: "لم يعد هذا الوقت متاحًا" })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/ar/pitches/${pitch.slug}`));
    await expect(slot(page, hour!)).toHaveAttribute("data-status", "taken");
    expect(await live(page)).toHaveLength(0);
    // The visitor can go on at once with another hour.
    await hold(page, "ar");
    expect(await live(page)).toHaveLength(1);
  });

  test("a time that is taken while the page is open leaves the choice, with a message", async ({ page }) => {
    await openPitch(page, "en");
    const [hour] = await freeRun(page, 1);
    await choose(page, [hour!]);
    await page.evaluate(
      ([key, at]) => localStorage.setItem("mq-mock:pitch-taken", JSON.stringify([`${key}|${at}`])),
      [await pitchId(page), hour!] as const,
    );
    await page.clock.fastForward(61_000);
    await expect(page.getByText("The time you chose is no longer available.")).toBeVisible();
    await expect(slot(page, hour!)).toHaveAttribute("data-status", "taken");
    await expect(bookButton(page, "en")).toHaveCount(0);
  });

  test("hours that fail to load are asked for again", async ({ page }) => {
    await openPitch(page, "en");
    await setScenario(page, { dropNext: ["getAvailability"] });
    await page.reload();
    const problem = page.getByRole("alert").filter({ hasText: "The hours could not be loaded" });
    await expect(problem).toContainText("We couldn't reach the server.");
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(seen(page, "[data-slot]").first()).toBeVisible();
  });

  test("a double press makes one booking", async ({ page }) => {
    await openPitch(page, "en");
    await choose(page, await freeRun(page, 1));
    await bookButton(page, "en").evaluate((button: HTMLButtonElement) => {
      button.click();
      button.click();
    });
    await page.waitForURL("**/checkout/pitch/*");
    expect(await stored(page)).toHaveLength(1);
  });

  test("a lost connection keeps the choice, and trying again makes one booking", async ({ page }) => {
    await openPitch(page, "en");
    const hours = await freeRun(page, 1);
    await choose(page, hours);
    await setScenario(page, { dropNext: ["createBooking"] });
    await bookButton(page, "en").click();
    await expect(page.getByRole("alert").filter({ hasText: "We couldn't reach the server." })).toBeVisible();
    await expect(slot(page, hours[0]!)).toHaveAttribute("aria-pressed", "true");
    await bookButton(page, "en").click();
    await page.waitForURL("**/checkout/pitch/*");
    expect(await stored(page)).toHaveLength(1);
  });

  test("going back shows the unfinished booking, to continue or to give up", async ({ page }) => {
    await openPitch(page, "en");
    const [hour] = await hold(page, "en");
    await page.goBack();
    const notice = page.getByRole("heading", { name: "You have an unfinished booking on this pitch" });
    await expect(notice).toBeVisible();
    await expect(slot(page, hour!)).toHaveAttribute("data-status", "mine");
    await expect(page.getByText("The time you chose is no longer available.")).toHaveCount(0);

    await page.getByRole("link", { name: "Finish booking" }).click();
    await page.waitForURL("**/checkout/pitch/*");
    expect(await stored(page)).toHaveLength(1);

    await page.goBack();
    const giveUp = page.getByRole("button", { name: "Give up this time" });
    const dialog = page.getByRole("dialog");
    await giveUp.click();
    await expect(dialog).toContainText("its time becomes available to others");
    await dialog.getByRole("button", { name: words.en.keep }).click();
    await expect(dialog).toBeHidden();
    await expect(notice).toBeVisible();
    expect(await live(page)).toHaveLength(1);

    await giveUp.click();
    await dialog.getByRole("button", { name: words.en.cancelConfirm }).click();
    await expect(notice).toHaveCount(0);
    await expect(slot(page, hour!)).toHaveAttribute("data-status", "free");
    expect(await live(page)).toHaveLength(0);
  });

  test("choosing another time replaces the hold instead of adding one", async ({ page }) => {
    await openPitch(page, "en");
    await hold(page, "en");
    await page.getByRole("link", { name: "Change the time" }).click();
    await page.waitForURL("**/pitches/**");
    await expect(seen(page, "[data-status=mine]").first()).toBeVisible();
    await hold(page, "en");
    expect(await live(page)).toHaveLength(1);
  });
});

test.describe("checkout", () => {
  test("every step survives a reload and the countdown goes on where it was", async ({ page }) => {
    await openPitch(page, "ar");
    await hold(page, "ar");
    const checkout = page.url();
    await chooseOption(playersField(page), "6");
    await page.clock.fastForward(120_000);
    await expect(page.getByRole("timer")).toHaveText(/07:/);
    await page.reload();
    await expect(page.getByRole("timer")).toHaveText(/07:/);
    await expect(nativeOf(playersField(page))).toHaveValue("6");

    await toPayment(page, "ar");
    await page.clock.fastForward(60_000);
    await page.reload();
    await expect(payButton(page, "ar")).toBeVisible();
    await expect(page.getByRole("timer")).toHaveText(/03:/);
    expect(page.url()).toBe(checkout);

    await payButton(page, "ar").click();
    await page.waitForURL("**/bookings/pitches/*");
    await expect(page.getByRole("heading", { level: 1, name: words.ar.booked })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: words.ar.booked })).toBeVisible();

    // The paid step cannot be reached again, by the back button or by its address.
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/ar/pitches/${pitch.slug}`));
    await page.goto(checkout);
    await page.waitForURL("**/bookings/pitches/*");
    expect(await stored(page)).toHaveLength(1);
  });

  test("the hold runs out: the page says so and leads back to the hours", async ({ page }) => {
    await openPitch(page, "en");
    const [hour] = await hold(page, "en");
    await page.clock.fastForward(10 * 60_000 + 1000);
    await expect(page.getByRole("heading", { name: "Time ran out" })).toBeVisible();
    await expect(page.getByRole("button", { name: words.en.toPayment })).toHaveCount(0);
    await page.getByRole("link", { name: "Choose a time again" }).click();
    await expect(slot(page, hour!)).toHaveAttribute("data-status", "free");
  });

  test("the time to confirm runs out: the hours go back", async ({ page }) => {
    await openPitch(page, "ar");
    await hold(page, "ar");
    await toPayment(page, "ar");
    await page.clock.fastForward(5 * 60_000 + 1000);
    await expect(page.getByRole("heading", { name: "انتهت المهلة" })).toBeVisible();
    await expect(payButton(page, "ar")).toHaveCount(0);
    await expect(page.getByText("فعاد الوقت متاحًا للجميع").filter({ visible: true })).toBeVisible();
  });

  test("a new step starts on screen, with the focus on its title", async ({ page }) => {
    await likeSafariOnPhone(page);
    await openPitch(page, "ar");
    await hold(page, "ar");
    await toPayment(page, "ar");
    await expect(page.getByRole("heading", { name: "تأكيد الحجز" })).toBeFocused();
    await expectWithinReach(payButton(page, "ar"));

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.clock.fastForward(5 * 60_000 + 1000);
    const ended = page.getByRole("heading", { name: "انتهت المهلة" });
    await expect(ended).toBeFocused();
    await expectWithinReach(ended);
    await expectWithinReach(page.getByRole("link", { name: "اختر وقتًا من جديد" }));
  });

  test("opening an unfinished booking leaves the focus and the scroll alone", async ({ page }) => {
    await openPitch(page, "en");
    await hold(page, "en");
    await toPayment(page, "en");
    const checkout = page.url();
    await page.goto("/en/pitches");
    await page.goto(checkout);
    await expect(payButton(page, "en")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Confirm your booking" })).not.toBeFocused();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("a declined payment can be tried again, and a double press pays once", async ({ page }) => {
    await openPitch(page, "en");
    await hold(page, "en");
    await toPayment(page, "en");
    await page.getByRole("button", { name: words.en.decline }).click();
    await expect(page.getByText("The booking was not confirmed")).toBeVisible();
    expect((await stored(page))[0]).toMatchObject({ status: "pendingPayment", payment: { attempts: 1 } });
    await payButton(page, "en").evaluate((button: HTMLButtonElement) => {
      button.click();
      button.click();
    });
    await page.waitForURL("**/bookings/pitches/*");
    expect((await stored(page))[0]).toMatchObject({ status: "confirmed", payment: { attempts: 2, status: "succeeded" } });
  });

  test("everything missing at the checkout is said at once, with the focus on the first", async ({ page }) => {
    await seed(page, { user: null, config: { demo: false } });
    await openPitch(page, "en");
    await hold(page, "en");
    await seen(page, "textarea[name=note]").fill("x".repeat(201));
    await page.getByRole("button", { name: words.en.toPayment }).click();
    const main = page.locator("#main:visible");
    for (const text of [en.contact.nameRequired, en.contact.phoneRequired, en.consent.termsRequired]) {
      await expect(main.getByText(text)).toBeVisible();
    }
    await expect(main.locator("input[name=name]")).toBeFocused();

    await main.locator("input[name=name]").fill("Demo Visitor");
    await main.locator("input[type=tel]").fill("050 123 4567");
    await page.getByRole("button", { name: words.en.toPayment }).click();
    await expect(seen(page, "textarea[name=note]")).toBeFocused();
    await seen(page, "textarea[name=note]").fill("");
    await page.getByRole("button", { name: words.en.toPayment }).click();
    await expect(seen(page, "input[name=terms]")).toBeFocused();
    expect((await stored(page))[0]?.status).toBe("held");
  });

  test("the note is limited to 200 characters and says so", async ({ page }) => {
    await openPitch(page, "en");
    await hold(page, "en");
    await seen(page, "textarea[name=note]").fill("x".repeat(201));
    await expect(page.getByText("The note is longer than 200 characters.")).toBeVisible();
    await seen(page, "input[name=terms]").check();
    await page.getByRole("button", { name: words.en.toPayment }).click();
    await expect(seen(page, "textarea[name=note]")).toBeFocused();
    expect((await stored(page))[0]?.status).toBe("held");
  });

  test("the booking can be given up before paying, after one question", async ({ page }) => {
    await openPitch(page, "ar");
    await hold(page, "ar");
    const giveUp = page.getByRole("button", { name: "ألغِ هذا الحجز" });
    const dialog = page.getByRole("dialog");
    await giveUp.click();
    await expect(dialog).toContainText("يعود الوقت متاحًا للآخرين");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(giveUp).toBeFocused();
    expect((await stored(page))[0]?.status).toBe("held");

    await giveUp.click();
    await dialog.getByRole("button", { name: words.ar.cancelConfirm }).click();
    const ended = page.getByRole("heading", { name: "أُلغي هذا الحجز" });
    await expect(ended).toBeFocused();
    await expect(ended).toBeInViewport();
    expect(await live(page)).toHaveLength(0);

    // It was never a booking: neither its page nor the list calls it one, or shows an amount.
    const { id } = (await stored(page))[0]!;
    const main = page.locator("#main:visible");
    await page.goto(`/ar/bookings/pitches/${id}`);
    await expect(main.getByText("لم يكتمل", { exact: true })).toBeVisible();
    await expect(main.getByRole("heading", { level: 1, name: "لم يكتمل هذا الحجز" })).toBeVisible();
    await expect(main.getByText("ريال سعودي")).toHaveCount(0);
    await page.goto("/ar/bookings?tab=past");
    const row = main.getByRole("article");
    await expect(row).toContainText("لم يكتمل");
    await expect(row).not.toContainText("أُلغي");
    await expect(row.getByText("ريال سعودي")).toHaveCount(0);
  });

  test("the time runs out behind the open question: the question goes with it", async ({ page }) => {
    await openPitch(page, "en");
    await hold(page, "en");
    await page.getByRole("button", { name: "Cancel this booking" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.clock.fastForward(10 * 60_000 + 1000);
    await expect(page.getByRole("heading", { name: "Time ran out" })).toBeFocused();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("an unpaid booking's own page counts down and leads back to finishing it", async ({ page }) => {
    await openPitch(page, "ar");
    await hold(page, "ar");
    const { id } = (await stored(page))[0]!;
    await page.goto(`/ar/bookings/pitches/${id}`);
    await expect(page.getByRole("heading", { level: 1, name: "أكمل حجزك" })).toBeVisible();
    await expect(page.getByRole("timer")).toBeVisible();
    await page.getByRole("main").getByRole("link", { name: "أكمل الحجز" }).click();
    await page.waitForURL("**/checkout/pitch/*");
    await toPayment(page, "ar");
    await page.goto(`/ar/bookings/pitches/${id}`);
    await page.clock.fastForward(5 * 60_000 + 1000);
    await expect(page.getByRole("heading", { level: 1, name: "انتهت مهلة هذا الحجز" })).toBeVisible();
  });

  test("a paid booking never opens as an unpaid one", async ({ page }) => {
    await openPitch(page, "en");
    await hold(page, "en");
    await toPayment(page, "en");
    await setScenario(page, { latencyMs: 400 });
    await page.evaluate(() => {
      const seenTitles: string[] = [];
      Object.assign(window, { seenTitles });
      new MutationObserver(() => {
        for (const title of document.querySelectorAll("h1")) if (title.checkVisibility()) seenTitles.push(title.innerText);
      }).observe(document.body, { childList: true, subtree: true });
    });
    await payButton(page, "en").click();
    await expect(page.getByRole("heading", { level: 1, name: words.en.booked })).toBeVisible();
    const titles = await page.evaluate(() => [...new Set((window as unknown as { seenTitles: string[] }).seenTitles)]);
    expect(titles.filter((title) => !["Finish your pitch booking", words.en.booked].includes(title))).toEqual([]);
  });

  test("an unknown booking says so on both pages", async ({ page }) => {
    for (const path of ["checkout/pitch", "bookings/pitches"]) {
      await page.goto(`/en/${path}/00000000-0000-4000-8000-000000000000`);
      await expect(page.getByRole("heading", { name: "We can't find this booking" })).toBeVisible();
    }
  });
});

test.describe("a confirmed booking", () => {
  test("is cancelled with one confirmation that names the refund", async ({ page }) => {
    await openPitch(page, "en");
    await bookPitch(page, "en", 2);
    const total = (await seen(page, "dd").filter({ hasText: "Saudi riyals" }).first().textContent())!;
    await page.getByRole("button", { name: words.en.cancel }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText(total);
    await expect(dialog).toContainText(words.en.refund);
    await dialog.getByRole("button", { name: words.en.keep }).click();
    await expect(dialog).toBeHidden();
    expect((await stored(page))[0]?.status).toBe("confirmed");

    await page.getByRole("button", { name: words.en.cancel }).click();
    await dialog.getByRole("button", { name: words.en.cancelConfirm }).click();
    await expect(page.getByRole("heading", { level: 1, name: "This booking was cancelled" })).toBeVisible();
    await expect(page.getByText(`Value of the cancelled booking: ${total}.`)).toBeVisible();
    await expect(page.getByRole("button", { name: words.en.cancel })).toHaveCount(0);
  });

  test("less than six hours ahead cannot be cancelled, and that is said before paying", async ({ page }) => {
    await openPitch(page, "ar", "2027-01-20");
    const soon = Date.parse("2027-01-20T16:00:00+03:00");
    const [hour] = await freeRun(page, 1, (at) => Date.parse(at) < soon);
    await choose(page, [hour!]);
    const warning = page.getByText("لا يمكن إلغاء هذا الحجز", { exact: true }).filter({ visible: true });
    await expect(warning.first()).toBeVisible();
    await bookButton(page, "ar").click();
    await page.waitForURL("**/checkout/pitch/*");
    await expect(warning.first()).toBeVisible();
    await toPayment(page, "ar");
    await expect(warning.first()).toBeVisible();
    await payButton(page, "ar").click();
    await page.waitForURL("**/bookings/pitches/*");
    await expect(page.getByText("انتهت مهلة الإلغاء في")).toBeVisible();
    await expect(page.getByRole("button", { name: words.ar.cancel })).toHaveCount(0);
  });

  test("moves to another time of the same length and price", async ({ page }) => {
    await openPitch(page, "en");
    await bookPitch(page, "en");
    const before = (await stored(page))[0]!;
    await page.getByRole("button", { name: "Change the time" }).click();
    const dialog = page.getByRole("dialog");
    const times = dialog.getByRole("radiogroup", { name: "Available start times" }).getByRole("radio");
    await times.first().locator("xpath=..").click();
    await expect(times.first()).toBeChecked();
    await dialog.getByRole("button", { name: "Move the booking to this time" }).click();
    await expect(dialog).toHaveCount(0);
    const after = (await stored(page))[0]!;
    expect(after.id).toBe(before.id);
    expect(after.startsAt).not.toBe(before.startsAt);
    expect(after.pricing).toEqual(before.pricing);
  });

  const changeNotice = {
    kind: "moved",
    reason: "أعمال صيانة",
    at: "2027-01-20T08:00:00Z",
    previousStartsAt: "2027-01-24T10:00:00Z",
    needsAnswer: true,
  };

  test("a change by the venue is explained and can be accepted", async ({ page }) => {
    await openPitch(page, "ar");
    await bookPitch(page, "ar");
    await editBooking(page, { changeNotice });
    await page.reload();
    await expect(page.getByText("غيّرت الإدارة موعد حجزك")).toBeVisible();
    await expect(page.getByText("السبب: أعمال صيانة")).toBeVisible();
    await page.getByRole("button", { name: "أقبل الموعد الجديد" }).click();
    await expect(page.getByRole("button", { name: "ألغِ واسترد المبلغ" })).toHaveCount(0);
    expect((await stored(page))[0]).toMatchObject({ status: "confirmed", changeNotice: { needsAnswer: false } });
  });

  test("a change by the venue can be declined for a refund, even after the deadline", async ({ page }) => {
    await openPitch(page, "en");
    await bookPitch(page, "en");
    await editBooking(page, { changeNotice, cancelDeadlineAt: "2027-01-20T07:00:00Z" });
    await page.reload();
    await page.getByRole("button", { name: "Cancel for a refund" }).click();
    await page.getByRole("dialog").getByRole("button", { name: words.en.cancelConfirm }).click();
    await expect(page.getByRole("heading", { level: 1, name: "This booking was cancelled" })).toBeVisible();
    expect((await stored(page))[0]).toMatchObject({ status: "cancelled", payment: { status: "refunded" } });
  });

  test("shows as completed after its time", async ({ page }) => {
    await openPitch(page, "en");
    await bookPitch(page, "en");
    await editBooking(page, { startsAt: "2027-01-19T10:00:00Z", endsAt: "2027-01-19T11:00:00Z" });
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "This booking has taken place" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Book this pitch again" })).toBeVisible();
  });

  test("one that staff recorded as a no-show afterwards says so in both languages", async ({ page }) => {
    await openPitch(page, "ar");
    await bookPitch(page, "ar");
    const { id } = (await stored(page))[0]!;
    await editBooking(page, { startsAt: "2027-01-19T10:00:00Z", endsAt: "2027-01-19T11:00:00Z", status: "completed" });
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "انتهى موعد هذا الحجز" })).toBeVisible();

    await editBooking(page, { status: "noShow" });
    for (const [lang, title, pill] of [
      ["ar", "سُجّل هذا الموعد دون حضور", "لم يحضر"],
      ["en", "This booking was recorded as a no-show", "No-show"],
    ] as const) {
      await page.goto(`/${lang}/bookings/pitches/${id}`);
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expect(seen(page, "main").getByText(pill, { exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: words[lang].cancel })).toHaveCount(0);
    }
  });
});

test("nothing in Arabic is written with Latin punctuation, nor said to a screen reader", async ({ page }) => {
  await page.goto("/ar/pitches");
  await expect(seen(page, "main").getByRole("link").first()).toBeVisible();
  expect(await latinPunctuation(page)).toEqual([]);

  await openPitch(page, "ar");
  await choose(page, await freeRun(page, 2));
  expect(await latinPunctuation(page)).toEqual([]);
  await bookButton(page, "ar").click();
  await page.waitForURL("**/checkout/pitch/*");
  await page.getByRole("button", { name: "ألغِ هذا الحجز" }).click();
  expect(await latinPunctuation(page)).toEqual([]);
  await page.keyboard.press("Escape");
  await toPayment(page, "ar");
  expect(await latinPunctuation(page)).toEqual([]);

  await payButton(page, "ar").click();
  await page.waitForURL("**/bookings/pitches/*");
  await page.getByRole("button", { name: words.ar.cancel }).click();
  await expect(page.getByRole("dialog")).toContainText(words.ar.refund);
  expect(await latinPunctuation(page)).toEqual([]);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "تغيير الموعد" }).click();
  await expect(page.getByRole("dialog").getByRole("radio").first()).toBeAttached();
  expect(await latinPunctuation(page)).toEqual([]);
});

/** The mock keys taken hours by the pitch's id, which its own catalogue call returns. */
async function pitchId(page: Page): Promise<string> {
  return seen(page, "[data-pitch]").first().getAttribute("data-pitch").then((id) => id ?? "");
}
