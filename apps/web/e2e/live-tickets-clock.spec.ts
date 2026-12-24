import { test, type Page } from "@playwright/test";
import {
  basketCount,
  expect,
  goToCheckout,
  like,
  main,
  onBooking,
  onCheckout,
  openStadium,
  payButton,
  picker,
  stadiumReady,
  texts,
} from "./tickets-helpers";
import { refuseNext } from "./refusal";
import {
  advanceClock,
  fillCheckout,
  keepSeats,
  live,
  matchOnSale,
  resetClock,
  Staff,
  staffPassword,
} from "./live-tickets-helpers";

/*
 * Deadlines, seen by moving the server's clock, and what staff do to a match. The clock is
 * everybody's: run this file with --workers=1 and not beside other tests on that server.
 * The matches made here end up called off, and stay in the list as such.
 */
test.skip(!live, "plays against the real server: set E2E_API_URL");
test.describe.configure({ mode: "serial", timeout: 90_000 });

const { common, tickets } = texts.en;
const day = 86_400_000;
const place = (project: string) => (project === "phone" ? 1 : 0);

async function holdOf(page: Page, matchId: string) {
  const response = await page.request.get(`/api/app/v1/matches/${matchId}/hold`);
  return response.status() === 204 ? null : ((await response.json()) as { expiresAt: string });
}

test.describe("deadlines", () => {
  test.afterEach(resetClock);

  test("kept seats go back by themselves, and nothing extends the time", async ({ page }, info) => {
    const match = await matchOnSale(page, place(info.project.name));
    await openStadium(page, "en", match.slug);
    await keepSeats(page);
    const first = (await holdOf(page, match.id))!;
    await picker(page, "[data-part=backBtn]").click();
    await page.reload();
    await stadiumReady(page);
    expect((await holdOf(page, match.id))!.expiresAt).toBe(first.expiresAt);

    await advanceClock(page, 575);
    await page.reload();
    await stadiumReady(page);
    await expect(basketCount(page)).toHaveText("1");
    await expect(picker(page, "[data-part=slot]").getByText(/^00:\d\d$/)).toBeVisible();
    await expect(basketCount(page)).toHaveText("0", { timeout: 35_000 });
    await expect(picker(page, "[data-part=toast]")).toBeVisible();
    expect(await holdOf(page, match.id)).toBeNull();
  });

  test("the time to complete the booking, then the time to pay, run out on screen", async ({ page }, info) => {
    const match = await matchOnSale(page, place(info.project.name));
    await openStadium(page, "en", match.slug);
    await keepSeats(page);
    await goToCheckout(page, "en");
    await advanceClock(page, 585);
    await page.reload();
    await onCheckout(page, "en");
    await expect(main(page).getByText(common.hold.expiredHold)).toBeVisible({ timeout: 20_000 });
    await expect(payButton(page, "en")).toBeDisabled();
    await main(page).getByRole("link", { name: tickets.checkout.chooseAgain }).click();
    await stadiumReady(page);

    await keepSeats(page);
    await goToCheckout(page, "en");
    await fillCheckout(page, "en");
    await refuseNext(page);
    await payButton(page, "en").click();
    await expect(main(page).getByText(common.confirm.declinedTitle)).toBeVisible();
    await main(page).getByRole("link", { name: tickets.checkout.orderDetails }).click();
    const id = await onBooking(page);
    await advanceClock(page, 285);
    await page.reload();
    await expect(main(page).getByRole("link", { name: tickets.order.pay })).toBeVisible();
    await expect(main(page).getByText(tickets.order.expiredTitle)).toBeVisible({ timeout: 25_000 });
    await expect(main(page).getByRole("link", { name: tickets.order.pay })).toHaveCount(0);
    const order = await (await page.request.get(`/api/app/v1/ticket-orders/${id}`)).json();
    expect(order.status).toBe("expired");
  });
});

test.describe("a match that staff change", () => {
  test.skip(staffPassword === "", "needs MQ_STAFF_PASSWORD");

  test("moved, moved again under the visitor's eyes, accepted, and called off at last", async ({ page }) => {
    const staff = await Staff.signIn();
    const match = await staff.createMatch(20);
    try {
      await openStadium(page, "en", match.slug);
      await keepSeats(page, 2);
      await goToCheckout(page, "en");
      await fillCheckout(page, "en");
      await payButton(page, "en").click();
      await onBooking(page);

      const start = Date.parse(match.kickoffAt);
      await staff.change(match, { kickoffAt: new Date(start + day).toISOString(), reason: "Pitch maintenance" });
      await page.reload();
      await expect(main(page).getByText(tickets.order.change.rescheduled)).toBeVisible();
      await expect(main(page).getByText(like(tickets.order.change.reason))).toContainText("Pitch maintenance");

      // The visitor says yes to a date that has changed once more: that is not taken as an answer.
      await staff.change(match, { kickoffAt: new Date(start + 2 * day).toISOString(), reason: "Weather" });
      const accept = main(page).getByRole("button", { name: tickets.order.change.accept });
      await accept.click();
      await expect(main(page).getByText(like(tickets.order.change.reason))).toContainText("Weather");
      await accept.click();
      await expect(accept).toHaveCount(0);
      await expect(main(page).getByRole("article")).toHaveCount(2);

      await staff.callOff(match, "Storm warning");
      await page.reload();
      await expect(main(page).getByText(tickets.order.change.cancelledMatch, { exact: true })).toBeVisible();
      await expect(main(page).getByText(like(tickets.order.refunded))).toBeVisible();
      await expect(main(page).getByRole("article").getByRole("img")).toHaveCount(0);
    } finally {
      await staff.callOff(match, "End of a test").catch(() => {});
      await staff.close();
    }
  });

  test("taken off sale while seats are being chosen: said, and nothing is kept", async ({ page }) => {
    const staff = await Staff.signIn();
    const match = await staff.createMatch(26);
    try {
      await openStadium(page, "en", match.slug);
      await staff.change(match, { salesPaused: true });
      await picker(page, "[data-action=best-overall]").click();
      await picker(page, "[data-part=card] [data-action=toggle-seat]").click();
      await expect(picker(page, "[data-part=toast]")).toContainText(tickets.errors.salesClosed);
      await expect(basketCount(page)).toHaveText("0");
    } finally {
      await staff.callOff(match, "End of a test").catch(() => {});
      await staff.close();
    }
  });
});
