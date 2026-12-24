import { expect, seen, slot, test, words } from "./pitches-helpers";
import {
  advanceClock,
  bookHours,
  bookingOf,
  fillDetails,
  holdHours,
  live,
  resetClock,
  secondsUntil,
  Staff,
  staffPassword,
} from "./live-pitches-helpers";

/*
 * Deadlines, seen by moving the server's clock, and what staff do to a booking. The clock is
 * everybody's: run this file with --workers=1 and not beside other tests on that server.
 */
test.skip(!live, "plays against the real server: set E2E_API_URL");
test.describe.configure({ mode: "serial", timeout: 90_000 });

test.describe("deadlines", () => {
  test.afterEach(resetClock);

  test("a hold runs out on screen, and its hour is free again", async ({ page }) => {
    const { hours } = await holdHours(page, "ar");
    const { holdExpiresAt, serverTime } = await bookingOf(page);
    await advanceClock(page, secondsUntil(holdExpiresAt!, serverTime) - 8);
    await page.reload();
    await expect(page.getByRole("heading", { name: "انتهت المهلة" })).toBeVisible({ timeout: 20_000 });
    expect((await bookingOf(page)).status).toBe("expired");

    await page.getByRole("link", { name: "اختر وقتًا من جديد" }).click();
    await expect(slot(page, hours[0]!)).toHaveAttribute("data-status", "free");
  });

  test("the time to pay runs out, and nothing is charged", async ({ page }) => {
    await holdHours(page, "en");
    await fillDetails(page, "en");
    const { id, paymentDueAt, serverTime } = await bookingOf(page);
    await advanceClock(page, secondsUntil(paymentDueAt!, serverTime) - 8);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Time ran out" })).toBeVisible({ timeout: 20_000 });

    await page.goto(`/en/bookings/pitches/${id}`);
    await expect(page.getByRole("heading", { level: 1, name: "This booking ran out of time" })).toBeVisible();
    expect(await bookingOf(page)).toMatchObject({ status: "expired", refundedMinor: null });
  });

  test("after its deadline a booking cannot be cancelled, and after its end it is over", async ({ page }) => {
    await bookHours(page, "ar");
    const cancel = page.getByRole("button", { name: words.ar.cancel });
    await expect(cancel).toBeVisible();

    const open = await bookingOf(page);
    await advanceClock(page, secondsUntil(open.cancelDeadlineAt, open.serverTime) + 5);
    await page.reload();
    await expect(page.getByText("انتهت مهلة الإلغاء في")).toBeVisible();
    await expect(cancel).toHaveCount(0);

    const closed = await bookingOf(page);
    await advanceClock(page, secondsUntil(closed.endsAt, closed.serverTime) + 5);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "انتهى موعد هذا الحجز" })).toBeVisible();
  });
});

test.describe("staff", () => {
  test.skip(!staffPassword, "needs MQ_STAFF_PASSWORD");
  let staff: Staff;
  test.beforeAll(async () => void (staff = await Staff.signIn()));
  test.afterAll(() => staff?.close());

  test("move a booking: the visitor accepts it, and is told when they cancel it", async ({ page }) => {
    const { totalMinor } = await bookHours(page, "ar");
    const startsAt = await staff.move(page, "صيانة أرضية الملعب");
    await page.reload();
    await expect(page.getByText("غيّرت الإدارة موعد حجزك")).toBeVisible();
    await expect(page.getByText("صيانة أرضية الملعب")).toBeVisible();
    await page.getByRole("button", { name: "أقبل الموعد الجديد" }).click();
    await expect(page.getByText("سُجّلت موافقتك على الموعد الجديد.")).toBeVisible();
    expect(await bookingOf(page)).toMatchObject({ status: "confirmed", startsAt });

    await staff.cancel(page, "إغلاق طارئ");
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "أُلغي هذا الحجز" })).toBeVisible();
    await expect(seen(page, "main").getByText("إغلاق طارئ")).toBeVisible();
    expect(await bookingOf(page)).toMatchObject({ status: "cancelled", refundedMinor: totalMinor });
  });

  test("move a booking: the visitor would rather have the money back", async ({ page }) => {
    const { totalMinor } = await bookHours(page, "en");
    await staff.move(page, "Tournament");
    await page.reload();
    await page.getByRole("button", { name: "Cancel for a refund" }).click();
    await page.getByRole("dialog").getByRole("button", { name: words.en.cancelConfirm }).click();
    await expect(page.getByRole("heading", { level: 1, name: "This booking was cancelled" })).toBeVisible();
    expect(await bookingOf(page)).toMatchObject({ status: "cancelled", refundedMinor: totalMinor });
  });

  test("record after the end that nobody came: the visitor reads it on the booking and in the list", async ({ page }) => {
    // Soon, so that the staff session lasts until then. Signing in with the clock ahead would
    // use up a code of the future, and lock that account out until the real time gets there.
    await bookHours(page, "ar", 1, 0, 10);
    const { endsAt, serverTime, id } = await bookingOf(page);
    await advanceClock(page, secondsUntil(endsAt, serverTime) + 60);
    try {
      await page.reload();
      await expect(page.getByRole("heading", { level: 1, name: "انتهى موعد هذا الحجز" })).toBeVisible();
      await staff.noShow(page);
      await page.reload();
      await expect(page.getByRole("heading", { level: 1, name: "سُجّل هذا الموعد دون حضور" })).toBeVisible();
      await expect(page.getByRole("button", { name: words.ar.cancel })).toHaveCount(0);
      await page.goto(`/en/bookings/pitches/${id}`);
      await expect(page.getByRole("heading", { level: 1, name: "This booking was recorded as a no-show" })).toBeVisible();
      await page.goto("/ar/bookings?tab=past");
      await expect(seen(page, "main").getByText("لم يحضر", { exact: true }).first()).toBeVisible();
    } finally {
      await resetClock();
    }
  });
});
