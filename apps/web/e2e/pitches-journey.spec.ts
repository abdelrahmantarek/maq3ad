import {
  bookButton,
  choose,
  expect,
  freeRun,
  live,
  minorOf,
  openPitch,
  pitch,
  payButton,
  playersField,
  pickDay,
  seen,
  slot,
  stored,
  test,
  toPayment,
  words,
  type Lang,
} from "./pitches-helpers";
import { choose as chooseOption } from "./select";

for (const lang of ["ar", "en"] as Lang[]) {
  test(`${lang}: two hours are booked from the list to the confirmation at one and the same total`, async ({
    page,
    baseURL,
  }) => {
    const foreign: string[] = [];
    page.on("request", (request) => {
      const { protocol, origin } = new URL(request.url());
      if (protocol.startsWith("http") && origin !== new URL(baseURL!).origin) foreign.push(request.url());
    });
    const problems: string[] = [];
    page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
    page.on("pageerror", (error) => problems.push(error.message));

    await openPitch(page, lang);
    await page.goto(`/${lang}/pitches`);
    await page.getByRole("link", { name: pitch[lang] }).click();
    await page.waitForURL(`**/${lang}/pitches/${pitch.slug}`);
    await expect(seen(page, "[data-status=free]").first()).toBeVisible();

    // Another day: it goes into the address and comes back with a reload.
    await pickDay(page, 4);
    await expect(page).toHaveURL(/\?day=2027-01-24$/);
    const hours = await freeRun(page, 2);
    await choose(page, hours);
    const slotTotals = await Promise.all(hours.map((hour) => slot(page, hour).locator("bdi").innerText()));
    const total = slotTotals.map(minorOf).reduce((sum, value) => sum + value, 0);

    await expect(bookButton(page, lang)).toHaveCount(1);
    await bookButton(page, lang).click();
    await page.waitForURL(`**/${lang}/checkout/pitch/*`);
    const checkout = page.getByRole("complementary", { name: lang === "ar" ? "ملخص الحجز" : "Booking summary" }).locator("[data-total]");
    expect(minorOf(await checkout.innerText())).toBe(total);

    // Nothing is agreed to in advance, and going on without the box says so.
    await expect(seen(page, "input[name=terms]")).not.toBeChecked();
    await page.getByRole("button", { name: words[lang].toPayment }).click();
    await expect(seen(page, "input[name=terms]")).toBeFocused();
    expect((await live(page))[0]?.status).toBe("held");

    await chooseOption(playersField(page), "8");
    await toPayment(page, lang);
    expect(minorOf(await payButton(page, lang).innerText())).toBe(total);
    // There are no card fields at all.
    await expect(seen(page, "main input, main iframe")).toHaveCount(0);

    await payButton(page, lang).click();
    await page.waitForURL(`**/${lang}/bookings/pitches/*`);
    await expect(page.getByRole("heading", { level: 1, name: words[lang].booked })).toBeVisible();
    const [booking] = await stored(page);
    expect(booking).toMatchObject({ status: "confirmed", players: 8, slots: 2, pricing: { totalMinor: total } });
    expect(booking?.startsAt).toBe(hours[0]);
    // The page speaks as a service that is running.
    await expect(page.getByRole("main")).not.toContainText(/تجريبي|demo/i);

    const calendar = page.getByRole("link", { name: lang === "ar" ? "أضف إلى تقويمك" : "Add to your calendar" });
    await expect(calendar).toHaveAttribute("href", /^data:text\/calendar/);
    const file = decodeURIComponent((await calendar.getAttribute("href")) ?? "");
    expect(file).toContain("BEGIN:VEVENT");
    expect(file).not.toMatch(/تجريبي|demo/i);

    // No personal detail and no other host at any point.
    expect(page.url()).not.toMatch(/name|phone|contact/i);
    expect(foreign).toEqual([]);
    expect(problems).toEqual([]);
  });
}

test("an hour that cannot be booked says why and does not join the choice", async ({ page }) => {
  await openPitch(page, "en", "2027-01-20");
  // 10:00 has just started: hours before it are over, and the reasons are words, not colours.
  await expect(seen(page, "[data-status=past]").first()).toContainText("Passed");
  const taken = seen(page, "[data-status=taken]").first();
  await expect(taken).toContainText("Booked");
  await expect(taken).toHaveAttribute("aria-disabled", "true");
  // Clear of the bar at the bottom, which a forced click would hit instead.
  await taken.evaluate((slot) => slot.scrollIntoView({ block: "center" }));
  await taken.click({ force: true });
  await expect(page.getByRole("status").filter({ hasText: "This hour is booked." })).toBeVisible();
  await expect(seen(page, "[aria-pressed=true]")).toHaveCount(0);
});

test("duration follows the free hours and stops at the limit", async ({ page }) => {
  await openPitch(page, "en");
  const hours = await freeRun(page, 2);
  await slot(page, hours[0]!).click();
  const duration = page.getByRole("radiogroup", { name: "Duration" });
  await duration.locator("label").filter({ hasText: "2 h" }).click();
  await expect(slot(page, hours[1]!)).toHaveAttribute("aria-pressed", "true");
  // Tapping the last hour again takes it back out.
  await slot(page, hours[1]!).click();
  await expect(duration.getByRole("radio", { name: "1 hour" })).toBeChecked();
});

test("the keyboard alone can choose a day and an hour", async ({ page, isMobile }) => {
  test.skip(isMobile, "no keyboard");
  await openPitch(page, "ar");
  const days = page.getByRole("radiogroup").first().getByRole("radio");
  await days.nth(4).focus();
  await page.keyboard.press("ArrowDown");
  await expect(days.nth(5)).toBeChecked();
  await expect(page).toHaveURL(/day=2027-01-25$/);
  const [hour] = await freeRun(page, 1);
  await slot(page, hour!).focus();
  await page.keyboard.press("Enter");
  await expect(slot(page, hour!)).toHaveAttribute("aria-pressed", "true");
  await expect(bookButton(page, "ar")).toBeVisible();
});
