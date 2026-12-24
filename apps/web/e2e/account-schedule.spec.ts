import { expect, test } from "@playwright/test";
import { sampleBookings } from "../src/features/schedule/api/samples";
import { expectNoSideScroll, guest, isPhone, memberOf, seed } from "./account-support";

const dayAfter = (date: string, days: number) => {
  const next = new Date(`${date}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
};

test.describe("my bookings", () => {
  test("shows what waits for payment, what staff changed, the next one and the rest", async ({ page }) => {
    await seed(page, { user: guest, bookings: true });
    await page.goto("/ar/bookings");
    const main = page.locator("#main:visible");
    await expect(main.getByRole("heading", { name: "بانتظار التأكيد" })).toBeVisible();
    await expect(main.getByRole("link", { name: "أكمل الحجز" })).toHaveCount(2);
    await expect(main.getByRole("link", { name: "أكمل الحجز" }).first()).toHaveAttribute("href", /^\/ar\/bookings\//);

    await expect(main.getByRole("heading", { name: "تغييرات تحتاج انتباهك" })).toBeVisible();
    for (const badge of ["نُقل موعده", "أُلغيت المباراة", "تغيّر الموعد"]) {
      await expect(main.getByText(badge, { exact: true })).toBeVisible();
    }
    // What happens without an answer, for both changes that wait for one.
    await expect(main.getByText(/إن لم تختر قبل الموعد الجديد يبقى حجزك عليه\./)).toHaveCount(2);
    await expect(main.getByRole("heading", { name: "حجزك القادم" })).toBeVisible();
    await expect(main.getByText("ثانية").first()).toBeVisible();
    await expect(main.getByText("احفظ حجوزاتك بحساب")).toBeVisible();
    await expectNoSideScroll(page);

    await main.getByRole("link", { name: "السابقة والملغاة" }).click();
    await expect(page).toHaveURL(/\?tab=past$/);
    // The match two weeks ago and the pitch after it: over is over, for both kinds.
    await expect(main.getByText("انتهى", { exact: true })).toHaveCount(2);
    await expect(main.getByText("أُلغي", { exact: true })).toHaveCount(2);
    await expect(main.getByText("مؤكد", { exact: true })).toHaveCount(0);
  });

  test("a match that was called off is among the cancelled ones at once, and still told about", async ({ page }) => {
    await seed(page, { user: guest, bookings: true });
    await page.goto("/en/bookings");
    const main = page.locator("#main:visible");
    const calledOff = main.getByRole("article").filter({ hasText: "Match cancelled" });
    await expect(calledOff).toHaveCount(1);

    await main.getByRole("link", { name: "Past and cancelled" }).click();
    await expect(page).toHaveURL(/\?tab=past$/);
    await expect(calledOff).toHaveCount(1);
    await expect(calledOff).toContainText("Cancelled");
    await expect(main.getByText("6 of 6", { exact: true })).toBeVisible();
  });

  test("a small phone opens on the countdown to the next booking", async ({ page }) => {
    test.skip(!isPhone(page), "About the first screen of a phone");
    await page.setViewportSize({ width: 360, height: 640 });
    await seed(page, { user: guest, bookings: true });
    await page.goto("/ar/bookings");
    // Also with two bookings above it that wait to be confirmed.
    const board = await page.locator("#main:visible").getByRole("article").first().getByRole("timer").boundingBox();
    const tabs = await page.getByRole("navigation").filter({ hasText: "الرئيسية" }).filter({ visible: true }).boundingBox();
    expect(board!.y + board!.height).toBeLessThanOrEqual(tabs!.y);
  });

  test("texts of the server are written in the digits of the site", async ({ page }) => {
    await seed(page, { user: guest, bookings: true });
    const main = page.locator("#main:visible");
    await page.goto("/ar/bookings");
    await expect(main.getByText(/الجولة \d/).first()).toBeVisible();
    expect(await main.innerText()).not.toMatch(/[٠-٩]/);
    await page.goto("/ar/calendar?view=list");
    await main.locator("[data-day] a").filter({ hasText: "نمور الكثبان × صقور الواحة" }).click();
    const panel = page.getByRole("dialog");
    await expect(panel.getByText(/الجولة \d/)).toBeVisible();
    expect(await panel.innerText()).not.toMatch(/[٠-٩]/);
  });

  test("a member is not asked to make an account", async ({ page }) => {
    await seed(page, { user: memberOf("en"), bookings: true });
    await page.goto("/en/bookings");
    const main = page.locator("#main:visible");
    await expect(main.getByRole("heading", { name: "Your next booking" })).toBeVisible();
    await expect(main.getByText("Keep your bookings with an account")).toHaveCount(0);
  });

  test("with nothing booked there are two ways to start, and still no session", async ({ page }) => {
    await seed(page, { user: null });
    await page.goto("/en/bookings");
    const main = page.locator("#main:visible");
    await expect(main.getByRole("link", { name: "Browse matches" })).toHaveAttribute("href", "/en/matches");
    await expect(main.getByRole("link", { name: "Browse pitches" })).toHaveAttribute("href", "/en/pitches");
    expect(await page.evaluate(() => localStorage.getItem("mq-mock:user"))).toBe("null");
  });

  test("the file of a booking is a real calendar file", async ({ page }) => {
    await seed(page, { user: guest, bookings: true });
    await page.goto("/en/bookings");
    await page.locator("#main:visible").getByRole("button", { name: "Add to your calendar" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("link", { name: "Google Calendar" })).toHaveAttribute("rel", /noreferrer/);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      dialog.getByRole("button", { name: "Calendar file (ics)" }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^maq3ad-.+\.ics$/);
  });
});

test.describe("my calendar", () => {
  test("opens on the month and keeps day and view in the address", async ({ page }) => {
    await seed(page, { user: guest, bookings: true });
    await page.goto("/en/calendar");
    const main = page.locator("#main:visible");
    const views = main.getByRole("radiogroup", { name: "View" });
    await expect(views.getByRole("radio", { name: "Month" })).toBeChecked();
    await expect(main.locator("[data-now-line]:visible").first()).toBeVisible();
    await expectNoSideScroll(page);

    await views.getByText("List").click();
    await expect(page).toHaveURL(/view=list/);
    await views.getByText("Month").click();
    await expect(page).toHaveURL(/view=month/);
    await main.getByRole("button", { name: "Next month" }).click();
    await expect(page).toHaveURL(/date=\d{4}-\d{2}-\d{2}/);
    // Read from the address: the heading follows it a moment later.
    const day = new URL(page.url()).searchParams.get("date")!;
    const month = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(day));
    const heading = main.getByRole("heading", { level: 2 }).first();
    await expect(heading).toHaveText(month);
    await page.reload();
    await expect(heading).toHaveText(month);
    await main.getByRole("button", { name: "Today", exact: true }).click();
    await expect(main.locator("[data-now-line]:visible").first()).toBeVisible();
  });

  test("the month is walked with the keyboard, along the reading direction", async ({ page }) => {
    await seed(page, { user: guest, bookings: true });
    await page.goto("/ar/calendar?view=month&date=2026-12-23");
    const focused = () => page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.date);
    const grid = page.locator("#main:visible").getByRole("grid");
    await grid.locator('[data-date="2026-12-23"]').focus();
    // Arabic reads to the left: the left arrow is the next day.
    await page.keyboard.press("ArrowLeft");
    await expect.poll(focused).toBe("2026-12-24");
    await page.keyboard.press("ArrowDown");
    await expect.poll(focused).toBe("2026-12-31");
    await page.keyboard.press("Home");
    // Weeks start on Sunday.
    await expect.poll(focused).toBe("2026-12-27");
    await page.keyboard.press("PageDown");
    await expect.poll(focused).toBe("2027-01-27");
    await expect(page).toHaveURL(/date=2027-01-27/);
  });

  test("the month is there without a booking too, with the ways to a first one under it", async ({ page }) => {
    await seed(page, { user: null });
    await page.goto("/ar/calendar");
    const main = page.locator("#main:visible");
    await expect(main.getByRole("grid")).toBeVisible();
    await expect(main.getByRole("heading", { name: "لا مواعيد قادمة في تقويمك" })).toBeVisible();
    await expect(main.getByRole("link", { name: "تصفّح المباريات" })).toHaveAttribute("href", "/ar/matches");
    await expect(main.locator("[data-has]")).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("mq-mock:user"))).toBe("null");
  });

  test("the nearest booking is one press away, with the time left until it", async ({ page }) => {
    await seed(page, { user: guest, bookings: true });
    await page.goto("/en/calendar?date=2026-01-05");
    const main = page.locator("#main:visible");
    const jump = main.getByRole("button", { name: /^Your next one:/ });
    await expect(jump).toContainText("to go");
    await jump.click();
    await expect(jump).toHaveCount(0);
    await expect(main.locator("[data-day]:visible").getByText("to go")).toBeVisible();
    await expect(main.locator('[data-has][aria-selected="true"]')).toHaveCount(1);
  });

  test("a booking opens beside the calendar; Back closes it", async ({ page }) => {
    await seed(page, { user: guest, bookings: true });
    await page.goto("/en/calendar?view=list");
    const main = page.locator("#main:visible");
    await main.locator("[data-day] a").first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("link", { name: "Open booking" })).toHaveAttribute("href", /^\/en\/bookings\//);
    await expect(dialog.getByText("Riyadh time")).toBeVisible();
    await expect(page).toHaveURL(/item=(match|pitch):/);
    const shared = page.url();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/view=list$/);

    // The address alone opens the same booking, and closing it stays in the calendar.
    await page.goto(shared);
    await expect(dialog.getByRole("link", { name: "Open booking" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/en\/calendar\?view=list&date=/);
  });

  test("the week strip moves day by day on a phone", async ({ page }) => {
    test.skip(!isPhone(page), "The strip is the phone's");
    await seed(page, { user: guest, bookings: true });
    await page.goto("/ar/calendar?view=week&date=2026-12-23");
    const strip = page.locator("#main:visible").getByRole("list", { name: "أيام الأسبوع" });
    await expect(strip.getByRole("button")).toHaveCount(7);
    await strip.getByRole("button").nth(5).click();
    await expect(page).toHaveURL(new RegExp(`date=${dayAfter("2026-12-20", 5)}`));
  });
});

test.describe("slots of the site's frame", () => {
  test("the bar appears only when something waits for payment", async ({ page }) => {
    await seed(page, { user: guest, bookings: true });
    await page.goto("/en/calendar");
    const bar = page.getByRole("complementary", { name: "Unfinished bookings" });
    await expect(bar).toContainText("2 bookings to confirm");
    // It never covers the page's title.
    const [barBox, titleBox] = [await bar.boundingBox(), await page.getByRole("heading", { level: 1 }).boundingBox()];
    expect((barBox?.y ?? 0) + (barBox?.height ?? 0)).toBeLessThanOrEqual(titleBox?.y ?? 0);
    await bar.getByRole("link", { name: "View" }).click();
    await expect(page).toHaveURL(/\/en\/bookings$/);
    await expect(bar).toHaveCount(0);
  });

  test("finishing a pitch opens the step that finishes it, from wherever it is offered", async ({ page }) => {
    const held = sampleBookings(Date.now()).pitchBookings.filter((booking) => booking.status === "held");
    await seed(page, { user: guest, bookings: { pitchBookings: held } });
    const finish = [
      ["/en/pitches", page.getByRole("complementary", { name: "Unfinished bookings" }).getByRole("link", { name: "Complete" })],
      ["/en/bookings", page.locator("#main:visible").getByRole("link", { name: "Complete booking" })],
      [`/en/calendar?view=list&item=pitch:${held[0]!.id}`, page.getByRole("dialog").getByRole("link", { name: "Complete booking" })],
    ] as const;
    for (const [path, link] of finish) {
      await page.goto(path);
      await link.click();
      await expect(page).toHaveURL(new RegExp(`/en/checkout/pitch/${held[0]!.id}$`));
      await expect(page.locator("#main:visible input[name=terms]")).toBeVisible();
    }
  });

  test("the bar stays away from a checkout, which has a clock of its own", async ({ page }) => {
    await seed(page, { user: guest, bookings: true });
    const bar = page.locator("[data-pending-bar]");
    for (const path of ["tickets/oasis-falcons-marsa-stars", "pitch/not-a-booking"]) {
      await page.goto("/en/login");
      await expect(bar).toContainText("2 bookings to confirm");
      await page.goto(`/en/checkout/${path}`);
      await expect(page.locator("button[aria-controls=account-menu]")).toBeVisible();
      await page.waitForTimeout(800);
      await expect(bar).toHaveCount(0);
    }
  });

  test("after a reload the bar has its place before the answer, so nothing moves under a finger", async ({ page }) => {
    await seed(page, { user: guest, bookings: true });
    await page.goto("/en/login");
    const bar = page.locator("[data-pending-bar]");
    await expect(bar).toContainText("2 bookings to confirm");
    expect(await page.evaluate(() => sessionStorage.getItem("mq:pending-until"))).toMatch(/^\d+$/);

    const button = page.locator("#main").getByRole("button", { name: "Sign in" });
    await page.reload();
    await expect(bar).toBeAttached();
    const before = await button.boundingBox();
    await expect(bar).toContainText("2 bookings to confirm");
    expect(await button.boundingBox()).toEqual(before);
  });

  test("a stranger gets no bar, no card and no session", async ({ page }) => {
    await seed(page, { user: null });
    await page.goto("/ar");
    await expect(page.locator("button[aria-controls=account-menu]")).toBeVisible();
    await page.waitForTimeout(800);
    await expect(page.locator("[data-pending-bar]")).toHaveCount(0);
    await expect(page.locator("#home-next-up")).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("mq-mock:user"))).toBe("null");
    await page.locator("button[aria-controls=account-menu]").click();
    // On a phone the menu also holds the other language and the site's own pages, after these.
    const ways = page.locator("#account-menu").getByRole("link");
    await expect(ways.nth(0)).toHaveText("دخول");
    await expect(ways.nth(1)).toHaveText("إنشاء حساب");
    await expect(page.locator("#account-menu").getByRole("link", { name: "حسابي" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.locator("#account-menu")).toHaveCount(0);
  });

  test("the home page counts down to the next booking", async ({ page }) => {
    await seed(page, { user: memberOf("ar"), bookings: true });
    await page.goto("/ar");
    const card = page.getByRole("region", { name: "حجزك القادم" });
    await expect(card.getByRole("timer")).toBeVisible();
    await expect(card.getByRole("link", { name: "كل حجوزاتي" })).toHaveAttribute("href", "/ar/bookings");
  });
});
