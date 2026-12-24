import {
  bookButton,
  expect,
  expectWithinReach,
  likeSafariOnPhone,
  minorOf,
  payButton,
  playersField,
  seen,
  slot,
  test,
  words,
  type Lang,
} from "./pitches-helpers";
import { refuseNext } from "./refusal";
import { choose as chooseOption } from "./select";
import {
  allPitches,
  bookHours,
  bookingOf,
  call,
  chooseHours,
  fillDetails,
  findFreeHours,
  holdHours,
  live,
  payDemo,
  requestId,
  watch,
} from "./live-pitches-helpers";

/* Booking a pitch on the real server, from the list to a refund. */
test.skip(!live, "plays against the real server: set E2E_API_URL");
test.describe.configure({ timeout: 90_000 });

const cards = "main ul > li a[href*='/pitches/']";

test("the list holds the server's pitches ready made, and filters them", async ({ page, request }) => {
  const pitches = await allPitches(page);
  const html = await (await request.get("/ar/pitches")).text();
  for (const pitch of pitches) expect(html).toContain(pitch.name.ar);

  await page.goto("/en/pitches");
  await expect(seen(page, cards)).toHaveCount(pitches.length);
  await page.getByText("Padel", { exact: true }).first().click();
  await expect(seen(page, cards)).toHaveCount(pitches.filter(({ sport }) => sport === "padel").length);
});

test("an address with no pitch behind it says so", async ({ page }) => {
  await page.goto("/en/pitches/no-such-pitch");
  await expect(seen(page, "main h1")).toBeVisible();
  await expect(seen(page, "[data-slot]")).toHaveCount(0);
});

for (const lang of ["ar", "en"] as Lang[]) {
  test(`${lang}: two hours are held, declined, paid and confirmed at the server's total`, async ({ page, request }) => {
    const bad = watch(page);
    const { hours, pitch, totalMinor } = await holdHours(page, lang, 2);
    expect(await bookingOf(page)).toMatchObject({ status: "held", startsAt: hours[0], slots: 2, pricing: { totalMinor } });

    await chooseOption(playersField(page), "2");
    await fillDetails(page, lang);
    expect(minorOf(await payButton(page, lang).innerText())).toBe(totalMinor);
    await refuseNext(page);
    await payButton(page, lang).click();
    await expect(page.getByText(lang === "ar" ? "لم يتأكد الحجز" : "The booking was not confirmed")).toBeVisible();

    await payDemo(page, lang);
    const booking = await bookingOf(page);
    expect(booking).toMatchObject({ status: "confirmed", players: 2, pricing: { totalMinor } });
    expect(booking.payment).toMatchObject({ status: "succeeded", attempts: 2 });
    await expect(seen(page, "main").getByText(pitch.name[lang]).first()).toBeVisible();

    // The calendar file is the owner's: it opens with this session and with no other.
    const link = page.getByRole("link", { name: lang === "ar" ? "أضف إلى تقويمك" : "Add to your calendar" });
    const href = (await link.getAttribute("href"))!;
    expect(await (await page.request.get(href)).text()).toContain("BEGIN:VEVENT");
    expect((await request.get(href)).status()).toBe(401);
    expect(bad).toEqual([]);
  });
}

test("on a phone the payment is on screen at once, and a second booking knows who books", async ({ page }) => {
  await likeSafariOnPhone(page);
  await holdHours(page, "ar");
  const name = seen(page, "input[name=name]");
  const typed = await name.isEditable();
  await fillDetails(page, "ar");
  await expect(page.getByRole("heading", { name: "تأكيد الحجز" })).toBeFocused();
  await expectWithinReach(payButton(page, "ar"));
  await payDemo(page, "ar");

  await holdHours(page, "ar");
  await expect(name).toHaveValue(typed ? "زائر تجريبي" : /.+/);
  await expect(seen(page, "input[name=phone]")).toHaveValue(typed ? "010 00000000" : /.+/);
});

test("an hour taken by somebody else in the meantime is refused, and the hours are read again", async ({
  page,
  request,
}) => {
  const wanted = await findFreeHours(page, 1);
  await chooseHours(page, "en", wanted);

  await call(request, "POST", "/auth/guest");
  const body = { pitchId: wanted.pitch.id, startsAt: wanted.hours[0], slots: 1, requestId: requestId() };
  const rival = await call<{ id: string }>(request, "POST", "/pitch-bookings", body);

  await bookButton(page, "en").click();
  await expect(page.getByText("This time is no longer available.")).toBeVisible();
  await expect(slot(page, wanted.hours[0]!)).toHaveAttribute("data-status", "taken");
  await call(request, "POST", `/pitch-bookings/${rival.id}/cancel`, { requestId: requestId() });
});

test("a booking moves to another time at the same price, then is cancelled and refunded", async ({ page }) => {
  const bad = watch(page);
  const { totalMinor } = await bookHours(page, "ar");
  const before = await bookingOf(page);

  await page.getByRole("button", { name: "تغيير الموعد" }).click();
  const dialog = page.getByRole("dialog");
  const times = dialog.getByRole("radiogroup").last().getByRole("radio");
  await expect(times.first()).toBeAttached();
  await times.first().locator("xpath=..").click();
  await dialog.getByRole("button", { name: "انقل الحجز إلى هذا الموعد" }).click();
  await expect(dialog).toHaveCount(0);
  const moved = await bookingOf(page);
  expect(moved.startsAt).not.toBe(before.startsAt);
  expect(moved.pricing.totalMinor).toBe(totalMinor);

  await page.getByRole("button", { name: words.ar.cancel }).click();
  await expect(dialog).toContainText(words.ar.refund);
  await dialog.getByRole("button", { name: words.ar.cancelConfirm }).click();
  await expect(page.getByRole("heading", { level: 1, name: "أُلغي هذا الحجز" })).toBeInViewport();
  expect(await bookingOf(page)).toMatchObject({ status: "cancelled", refundedMinor: totalMinor });
  expect(bad).toEqual([]);
});

test("a booking is given up before paying only after a question, and its hour is free again", async ({ page }) => {
  const { hours } = await holdHours(page, "ar");
  const giveUp = page.getByRole("button", { name: "ألغِ هذا الحجز" });
  const dialog = page.getByRole("dialog");
  await giveUp.click();
  await dialog.getByRole("button", { name: words.ar.keep }).click();
  await expect(dialog).toBeHidden();
  expect((await bookingOf(page)).status).toBe("held");

  await giveUp.click();
  await dialog.getByRole("button", { name: words.ar.cancelConfirm }).click();
  await expect(page.getByRole("heading", { name: "أُلغي هذا الحجز" })).toBeFocused();
  expect((await bookingOf(page)).status).toBe("cancelled");
  await page.getByRole("link", { name: "اختر وقتًا من جديد" }).click();
  await expect(slot(page, hours[0]!)).toHaveAttribute("data-status", "free");
});

test("a booking is shown to nobody but its owner", async ({ page, browser, baseURL }) => {
  await holdHours(page, "en");
  const { id } = await bookingOf(page);
  const stranger = await browser.newContext({ baseURL });
  const other = await stranger.newPage();
  await other.goto(`/en/bookings/pitches/${id}`);
  await expect(other.getByRole("heading", { name: "We can't find this booking" })).toBeVisible();
  await stranger.close();
  await call(page.request, "POST", `/pitch-bookings/${id}/cancel`, { requestId: requestId() });
});
