import { test } from "@playwright/test";
import {
  acceptTerms,
  amount,
  basketCount,
  book,
  declineButton,
  expect,
  goToCheckout,
  keepBestSeats,
  keepButton,
  like,
  listBasket,
  main,
  mock,
  onBooking,
  onCheckout,
  openMatch,
  openStadium,
  orders,
  payButton,
  picker,
  serverTab,
  soonMatch,
  stadiumReady,
  texts,
  tickSeats,
  total,
} from "./tickets-helpers";
import { choose } from "./select";

test.describe.configure({ timeout: 90_000 });

const { common, matches, tickets } = texts.en;
const minutes = (n: number) => n * 60_000;

test.describe("choosing seats", () => {
  test("a seat somebody else was faster to get is refused, and another can be had", async ({ page }) => {
    await mock(await serverTab(page), (server) => server.scenario({ takeNextHold: 1 }));
    await openStadium(page, "en");
    await picker(page, "[data-action=best-overall]").click();
    const place = await picker(page, "[data-part=card] h2").textContent();
    await picker(page, "[data-part=card] [data-action=toggle-seat]").click();
    await expect(picker(page, "[data-part=toast]")).toBeVisible();
    await expect(basketCount(page)).toHaveText("0");
    await expect(picker(page, "[data-part=card] [data-action=toggle-seat]")).toHaveCount(0);
    while ((await main(page).locator(".sm").getAttribute("data-mode")) !== "stadium") {
      await picker(page, "[data-part=backBtn]").click();
    }
    await keepBestSeats(page);
    expect(await picker(page, "[data-part=card] h2").textContent()).not.toBe(place);
  });

  test("kept seats survive a reload with the same deadline", async ({ page }) => {
    await openStadium(page, "en");
    await keepBestSeats(page);
    await mock(page, (server) => server.advance(4 * 60_000));
    await page.reload();
    await stadiumReady(page);
    await expect(basketCount(page)).toHaveText("1");
    await expect(picker(page, "[data-part=slot]").getByText(/^05:\d\d$/)).toBeVisible();
  });

  test("kept seats go back when the time runs out", async ({ page }) => {
    await openStadium(page, "en");
    await keepBestSeats(page);
    await mock(page, (server, ms) => server.advance(ms), minutes(11));
    await expect(basketCount(page)).toHaveText("0", { timeout: 15_000 });
    await expect(picker(page, "[data-part=toast]")).toBeVisible();
  });

  test("a ticked seat that somebody else takes is named in the list, and leaves room for another", async ({ page }) => {
    const [first, second] = await tickSeats(page, "en", openMatch, 2);
    await expect(keepButton(page, "en")).toHaveText(tickets.list.hold.two.replace("{n}", "2"));
    const taken = { slug: openMatch, seat: first!.seat };
    await mock(await serverTab(page), (server, { slug, seat }) => server.take(slug, [seat]), taken);
    // It is told at the next look at the seats, before anything is pressed.
    const told = main(page).getByRole("alert").filter({ hasText: first!.name });
    await expect(told).toBeVisible({ timeout: 15_000 });
    await expect(told).not.toContainText(second!.name);
    await expect(keepButton(page, "en")).toHaveText(tickets.list.hold.one);
    await expect(listBasket(page, "en")).toHaveCount(0);

    await main(page).getByRole("group").getByRole("checkbox", { checked: false, disabled: false }).last().focus();
    await page.keyboard.press("Space");
    await expect(told).toHaveCount(0);
    await keepButton(page, "en").click();
    await expect(page.getByText(tickets.list.held.two.replace("{n}", "2"))).toBeVisible();
    await expect(listBasket(page, "en")).toHaveCount(2);
  });

  test("a seat lost at the very moment of keeping it is named too, and nothing smaller is kept", async ({ page }) => {
    const ticked = await tickSeats(page, "en", openMatch, 2);
    await mock(await serverTab(page), (server) => server.scenario({ takeNextHold: 1 }));
    await keepButton(page, "en").click();
    const told = main(page).getByRole("alert").filter({ hasText: like(tickets.list.lost.one) });
    await expect(told).toBeVisible();
    const text = (await told.textContent())!;
    expect(ticked.filter(({ name }) => text.includes(name))).toHaveLength(1);
    await expect(listBasket(page, "en")).toHaveCount(0);
    await expect(keepButton(page, "en")).toHaveText(tickets.list.hold.one);
  });

  test("without 3D graphics the list opens by itself", async ({ page }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        return kind.startsWith("webgl") ? null : original.call(this, kind as "2d", ...(rest as []));
      } as typeof original;
    });
    await page.goto(`/en/matches/${openMatch}/seats`);
    await expect(main(page).getByText(tickets.seats.failure.webgl)).toBeVisible({ timeout: 30_000 });
    await expect(main(page).getByRole("combobox").first()).toBeVisible();
  });

  test("a match that is not on sale says so instead of showing seats", async ({ page }) => {
    await page.goto("/en/matches/oasis-falcons-valley-lions/seats");
    await expect(main(page).getByText(tickets.seats.closedTitle)).toBeVisible({ timeout: 30_000 });
    await expect(main(page).locator("canvas")).toHaveCount(0);
    await page.goto("/en/matches/oasis-falcons-valley-lions");
    await expect(main(page).getByText("Seats go on sale").filter({ visible: true }).first()).toBeVisible();
    await expect(main(page).getByRole("link", { name: matches.detail.choose })).toHaveCount(0);
  });
});

test.describe("checkout", () => {
  test("a declined payment keeps the booking, and a reload finds it again", async ({ page }) => {
    await openStadium(page, "en");
    await keepBestSeats(page, 2);
    await goToCheckout(page, "en");
    const price = await amount(total(page, "en"));

    await page.reload();
    await onCheckout(page, "en");
    expect(await amount(total(page, "en"))).toBe(price);

    await acceptTerms(page);
    await declineButton(page, "en").click();
    await expect(main(page).getByText(common.confirm.declinedTitle)).toBeVisible();
    expect((await orders(page)).map((order) => order.status)).toEqual(["pendingPayment"]);

    await page.reload();
    await expect(main(page).getByText(like(tickets.checkout.pendingNote))).toBeVisible();
    expect(await amount(total(page, "en"))).toBe(price);
    await payButton(page, "en").click();
    const id = await onBooking(page);

    await page.reload();
    await expect(main(page).getByRole("article")).toHaveCount(2);
    expect(await orders(page)).toMatchObject([{ id, status: "confirmed" }]);
  });

  test("pressing twice, or again after a lost answer, books once", async ({ page }) => {
    await openStadium(page, "en");
    await keepBestSeats(page);
    await goToCheckout(page, "en");
    await acceptTerms(page);
    await mock(page, (server) => server.scenario({ dropNext: ["createOrder"], latencyMs: 300 }));
    await payButton(page, "en").dblclick();
    await expect(main(page).getByText(common.confirm.failed)).toBeVisible();
    await mock(page, (server) => server.scenario({ dropNext: ["payDemo"], latencyMs: 300 }));
    await payButton(page, "en").dblclick();
    await expect(main(page).getByText(common.confirm.failed)).toBeVisible();
    await payButton(page, "en").click();
    const id = await onBooking(page);
    expect(await orders(page)).toMatchObject([{ id, status: "confirmed" }]);
    await expect(main(page).getByRole("article")).toHaveCount(1);
  });

  for (const lang of ["ar", "en"] as const) {
    const { checkout, seatLine } = texts[lang].tickets;

    test(`${lang}: a basket that was changed in another tab is shown before anything is confirmed`, async ({ page }) => {
      await openStadium(page, lang);
      await keepBestSeats(page, 3);
      await goToCheckout(page, lang);
      const lines = main(page).getByRole("listitem").filter({ hasText: like(seatLine) });
      await expect(lines).toHaveCount(3);
      const three = await amount(payButton(page, lang));
      await acceptTerms(page);
      const elsewhere = await serverTab(page);
      const kept = await elsewhere.evaluate(() => {
        let seats: number[] = [];
        window.maq3adMock.basket("oasis-falcons-marsa-stars", (now) => (seats = now).slice(0, 2));
        return seats;
      });
      expect(kept).toHaveLength(3);
      // The page cannot know yet; the button still has the old amount on it.
      expect(await amount(payButton(page, lang))).toBe(three);

      const told = main(page).getByRole("group", { name: texts[lang].tickets.errors.holdChanged });
      await payButton(page, lang).click();
      await expect(told).toBeFocused();
      await expect(told).toBeInViewport({ ratio: 1 });
      await expect(told).toContainText(checkout.changedText);
      await expect(lines).toHaveCount(2);
      const two = await amount(payButton(page, lang));
      expect(two).toBe((three / 3) * 2);
      expect(await amount(total(page, lang))).toBe(two);
      expect(await orders(page)).toEqual([]);
      // What was typed and ticked is still there.
      await expect(main(page).getByRole("checkbox").first()).toBeChecked();

      // Once more, and this time more seats than were on screen: the dearer basket is asked about too.
      await mock(elsewhere, (server, seats) => server.basket("oasis-falcons-marsa-stars", () => seats), kept);
      await payButton(page, lang).click();
      await expect(lines).toHaveCount(3);
      await expect(told).toBeFocused();
      expect(await amount(payButton(page, lang))).toBe(three);
      expect(await orders(page)).toEqual([]);

      await payButton(page, lang).click();
      const id = await onBooking(page);
      expect(await amount(total(page, lang))).toBe(three);
      await expect(main(page).getByRole("article")).toHaveCount(3);
      expect(await orders(page)).toMatchObject([{ id, status: "confirmed" }]);
    });

    test(`${lang}: a basket that was emptied in another tab leads back to the seats`, async ({ page }) => {
      await openStadium(page, lang);
      await keepBestSeats(page);
      await goToCheckout(page, lang);
      await acceptTerms(page);
      await mock(await serverTab(page), (server) => server.basket("oasis-falcons-marsa-stars", () => []));
      await payButton(page, lang).click();
      await expect(page.getByRole("alert").filter({ hasText: checkout.emptied })).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`/${lang}/matches/${openMatch}/seats$`));
      await stadiumReady(page);
      await expect(basketCount(page)).toHaveText("0");
      expect(await orders(page)).toEqual([]);
    });
  }

  test("an order made in another tab is confirmed here only after it was shown", async ({ page }) => {
    await openStadium(page, "en");
    await keepBestSeats(page, 2);
    await goToCheckout(page, "en");
    await acceptTerms(page);
    const other = await page.context().newPage();
    await other.goto(`/en/checkout/tickets/${openMatch}`);
    await onCheckout(other, "en");
    await acceptTerms(other);
    await declineButton(other, "en").click();
    await expect(main(other).getByText(common.confirm.declinedTitle)).toBeVisible();

    await payButton(page, "en").click();
    await expect(main(page).getByRole("group", { name: tickets.errors.holdChanged })).toBeFocused();
    await expect(main(page).getByText(like(tickets.checkout.pendingNote))).toBeVisible();
    expect((await orders(page)).map((order) => order.status)).toEqual(["pendingPayment"]);
    await payButton(page, "en").click();
    const id = await onBooking(page);
    expect(await orders(page)).toMatchObject([{ id, status: "confirmed" }]);
  });

  test("the back button returns to the seats with the basket as it was", async ({ page }) => {
    await openStadium(page, "en");
    await keepBestSeats(page);
    await goToCheckout(page, "en");
    await page.goBack();
    await stadiumReady(page);
    await expect(basketCount(page)).toHaveText("1");
    await page.goForward();
    await onCheckout(page, "en");
    await acceptTerms(page);
    await payButton(page, "en").click();
    await onBooking(page);
    // The checkout is over: going back leads past it, to seats with an empty basket.
    await page.goBack();
    await stadiumReady(page);
    await expect(basketCount(page)).toHaveText("0");
  });

  test("the time to complete the booking runs out", async ({ page }) => {
    await openStadium(page, "en");
    await keepBestSeats(page);
    await goToCheckout(page, "en");
    // The end is noticed by a clock that runs, so it has to be running.
    await expect(main(page).getByRole("timer").first()).toHaveText(/\d\d:\d\d/);
    // The shorter time to pay does not come as a surprise.
    await expect(main(page).getByText(like(tickets.checkout.payWindow.other))).toBeVisible();
    await mock(page, (server, ms) => server.advance(ms), minutes(11));
    await expect(main(page).getByText(common.hold.expiredHold)).toBeVisible();
    await expect(payButton(page, "en")).toBeDisabled();
    await page.reload();
    await expect(main(page).getByText(tickets.checkout.nothingTitle)).toBeVisible();
    await main(page).getByRole("link", { name: tickets.checkout.chooseSeats }).click();
    await stadiumReady(page);
  });

  test("the time to pay runs out", async ({ page }) => {
    await openStadium(page, "en");
    await keepBestSeats(page);
    await goToCheckout(page, "en");
    await acceptTerms(page);
    await declineButton(page, "en").click();
    await expect(main(page).getByText(common.confirm.declinedTitle)).toBeVisible();
    const [order] = await orders(page);
    const checkout = await page.context().newPage();
    await checkout.goto(`/en/checkout/tickets/${openMatch}`);
    await expect(main(checkout).getByText(like(tickets.checkout.pendingNote))).toBeVisible();
    await expect(main(checkout).getByText(like(tickets.checkout.payWindow.other))).toHaveCount(0);
    await page.goto(`/en/bookings/tickets/${order!.id}`);
    await expect(main(page).getByRole("link", { name: tickets.order.pay })).toBeVisible();
    await mock(page, (server, ms) => server.advance(ms), minutes(16));
    await expect(main(page).getByText(tickets.order.expiredTitle)).toBeVisible();
    await expect(main(page).getByRole("link", { name: tickets.order.pay })).toHaveCount(0);
    await expect(main(page).getByRole("article")).toHaveCount(0);
    await expect(main(page).getByText(common.price.riyals)).toHaveCount(0);

    // The checkout stops saying that only the payment is left.
    await mock(checkout, (server) => server.advance(0));
    await expect(main(checkout).getByText(common.hold.expiredPayment)).toBeVisible({ timeout: 15_000 });
    await expect(main(checkout).getByText(like(tickets.checkout.pendingNote))).toHaveCount(0);
  });

  test("an unpaid booking is paid from its own page", async ({ page }) => {
    await openStadium(page, "en");
    await keepBestSeats(page);
    await goToCheckout(page, "en");
    await acceptTerms(page);
    await declineButton(page, "en").click();
    await expect(main(page).getByText(common.confirm.declinedTitle)).toBeVisible();
    await main(page).getByRole("link", { name: tickets.checkout.orderDetails }).click();
    await onBooking(page);
    await main(page).getByRole("link", { name: tickets.order.pay }).click();
    await onCheckout(page, "en");
    await payButton(page, "en").click();
    await onBooking(page);
    await expect(main(page).getByRole("article")).toHaveCount(1);
  });

  for (const lang of ["ar", "en"] as const) {
    test(`${lang}: a booking given up before it was confirmed reads as not completed, without an amount`, async ({ page }) => {
      const { order: t, checkout } = texts[lang].tickets;
      const { bookingStatus, price } = texts[lang].common;
      await openStadium(page, lang);
      await keepBestSeats(page, 2);
      await goToCheckout(page, lang);
      await acceptTerms(page);
      await declineButton(page, lang).click();
      await main(page).getByRole("link", { name: checkout.orderDetails }).click();
      const id = await onBooking(page);
      await expect(main(page).getByText(price.riyals).first()).toBeAttached();

      await main(page).getByRole("button", { name: t.cancel.button }).click();
      await page.getByRole("dialog").getByRole("button", { name: t.cancel.confirm }).click();
      for (const again of [false, true]) {
        if (again) await page.reload();
        await expect(main(page).getByText(t.incompleteTitle, { exact: true })).toBeVisible();
        await expect(main(page).getByText(bookingStatus.expired, { exact: true })).toBeVisible();
        await expect(main(page).getByText(bookingStatus.cancelled, { exact: true })).toHaveCount(0);
        await expect(main(page).getByText(t.cancelledTitle, { exact: true })).toHaveCount(0);
        await expect(main(page).getByText(price.riyals)).toHaveCount(0);
      }
      expect(await orders(page)).toMatchObject([{ id, status: "cancelled" }]);

      // The list says the same.
      await page.goto(`/${lang}/bookings?tab=past`);
      const row = main(page).getByRole("article");
      await expect(row).toContainText(bookingStatus.expired);
      await expect(row.getByText(price.riyals)).toHaveCount(0);
    });
  }

  test("nothing kept, nothing to pay for", async ({ page }) => {
    await page.goto(`/en/checkout/tickets/${openMatch}`);
    await expect(main(page).getByText(tickets.checkout.nothingTitle)).toBeVisible();
    await expect(payButton(page, "en")).toHaveCount(0);
  });
});

test.describe("a booking", () => {
  const cancel = tickets.order.cancel;

  test("is cancelled with one question that names its total", async ({ page }) => {
    await book(page, "en", { seats: 2 });
    const price = await amount(total(page, "en"));
    await main(page).getByRole("button", { name: cancel.button }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText(cancel.refund);
    expect(await amount(dialog.locator("p").filter({ hasText: cancel.refund }))).toBe(price);

    await dialog.getByRole("button", { name: cancel.keep }).click();
    await expect(dialog).toBeHidden();
    await main(page).getByRole("button", { name: cancel.button }).click();
    await dialog.getByRole("button", { name: cancel.confirm }).dblclick();

    await expect(main(page).getByText(tickets.order.cancelledTitle)).toBeVisible();
    await expect(main(page).getByText(like(tickets.order.refunded))).toBeVisible();
    // A cancelled ticket has no code left to show.
    await expect(main(page).getByRole("article")).toHaveCount(2);
    await expect(main(page).getByRole("article").getByRole("img")).toHaveCount(0);
    await expect(main(page).getByRole("button", { name: cancel.button })).toHaveCount(0);
    expect(await orders(page)).toMatchObject([{ status: "cancelled" }]);
  });

  test("close to kick-off cannot be cancelled, which is said before paying", async ({ page }) => {
    await openStadium(page, "en", soonMatch);
    await keepBestSeats(page);
    await goToCheckout(page, "en");
    await expect(main(page).getByText(common.cancellation.closedTitle)).toBeVisible();
    await acceptTerms(page);
    await payButton(page, "en").click();
    await onBooking(page);
    await expect(main(page).getByText(like(cancel.closed))).toBeVisible();
    await expect(main(page).getByRole("button", { name: cancel.button })).toHaveCount(0);
  });

  test("moved to another day asks for an answer: accept", async ({ page }) => {
    await book(page, "en");
    const later = new Date(Date.now() + 20 * 86_400_000).toISOString();
    await mock(page, (server, at) => server.reschedule("oasis-falcons-marsa-stars", at, "Pitch maintenance"), later);
    await page.reload();
    await expect(main(page).getByText(tickets.order.change.rescheduled)).toBeVisible();
    await expect(main(page).getByText(like(tickets.order.change.reason))).toContainText("Pitch maintenance");
    await main(page).getByRole("button", { name: tickets.order.change.accept }).click();
    await expect(main(page).getByRole("button", { name: tickets.order.change.accept })).toHaveCount(0);
    await expect(main(page).getByRole("article")).toHaveCount(1);
  });

  test("moved to another day asks for an answer: cancel, even close to kick-off", async ({ page }) => {
    await book(page, "en", { slug: soonMatch });
    const later = new Date(Date.now() + 30 * 3_600_000).toISOString();
    await mock(page, (server, at) => server.reschedule("harbour-waves-dune-tigers", at, "Weather"), later);
    await page.reload();
    await main(page).getByRole("button", { name: tickets.order.change.cancel }).click();
    await page.getByRole("dialog").getByRole("button", { name: cancel.confirm }).click();
    await expect(main(page).getByText(like(tickets.order.refunded))).toBeVisible();
  });

  test("of a match that is called off is cancelled without being asked", async ({ page }) => {
    await book(page, "en");
    await mock(page, (server) => server.cancelMatch("oasis-falcons-marsa-stars", "Storm warning"));
    await page.reload();
    await expect(main(page).getByText(tickets.order.change.cancelledMatch, { exact: true })).toBeVisible();
    await expect(main(page).getByText(like(tickets.order.refunded))).toBeVisible();
  });

  test("that does not exist, or belongs to nobody here, is explained", async ({ page }) => {
    await page.goto("/en/bookings/tickets/00000000-0000-4000-8000-000000000000");
    await expect(main(page).getByText(tickets.order.signInTitle)).toBeVisible();
    await openStadium(page, "en");
    await keepBestSeats(page);
    await page.goto("/en/bookings/tickets/00000000-0000-4000-8000-000000000000");
    await expect(main(page).getByText(tickets.order.notFoundTitle)).toBeVisible();
  });
});

test.describe("matches", () => {
  test("filters live in the address, survive a reload and can be cleared", async ({ page }) => {
    await page.goto("/en/matches");
    const cards = main(page).locator('a[href*="/en/matches/"]').filter({ visible: true });
    await expect(cards.first()).toBeVisible();
    const all = await cards.count();
    await choose(main(page).getByRole("combobox", { name: matches.filters.team }), { index: 1 });
    await expect(page).toHaveURL(/[?&]team=/);
    await expect.poll(() => cards.count()).toBeLessThan(all);
    const some = await cards.count();
    await page.reload();
    await expect.poll(() => cards.count()).toBe(some);
  });

  test("an unknown match is a page that says so", async ({ page }) => {
    await page.goto("/en/matches/no-such-match");
    await expect(page.getByText(matches.notFoundTitle).or(page.getByRole("heading", { level: 1 })).first()).toBeVisible();
    await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
  });
});
