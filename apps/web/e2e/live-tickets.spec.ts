import { test } from "@playwright/test";
import {
  amount,
  basketCount,
  expect,
  goToCheckout,
  keepButton,
  like,
  listBasket,
  main,
  onBooking,
  onCheckout,
  openStadium,
  payButton,
  picker,
  pickWithFinger,
  stadiumReady,
  texts,
  tickSeats,
  total,
  watchErrors,
  type Lang,
} from "./tickets-helpers";
import { refuseNext } from "./refusal";
import { fillCheckout, keepSeats, live, matchOnSale, matchSoon, season, watchApi } from "./live-tickets-helpers";

test.skip(!live, "plays against the real server: set E2E_API_URL");
test.describe.configure({ timeout: 90_000 });

/** Tests that run at the same time look at different matches. */
const place = (project: string, n: number) => n * 2 + (project === "phone" ? 1 : 0);

for (const [n, lang] of (["ar", "en"] as Lang[]).entries()) {
  const t = texts[lang];

  test(`${lang}: from the list to tickets with a code, and the money back`, async ({ page }, info) => {
    const errors = watchErrors(page);
    const refusals = watchApi(page);
    const match = await matchOnSale(page, place(info.project.name, n));

    await page.goto(`/${lang}/matches`);
    await main(page).locator(`a[href$="/matches/${match.slug}"]`).first().click();
    await main(page).getByRole("link", { name: t.matches.detail.choose }).filter({ visible: true }).first().click();
    await stadiumReady(page);
    await keepSeats(page, 2);
    const each = await amount(picker(page, "[data-part=card] .sm-price"));

    // The basket is the server's: another visit to the page finds it, with the time that is left.
    await page.reload();
    await stadiumReady(page);
    await expect(basketCount(page)).toHaveText("2");
    await picker(page, "[data-part=basketBtn]").click();
    expect(await amount(picker(page, "[data-part=total]"))).toBe(2 * each);
    await picker(page, "[data-part=drawer] [data-action=checkout]").click();

    await onCheckout(page, lang);
    expect(await amount(total(page, lang))).toBe(2 * each);
    await fillCheckout(page, lang);
    await refuseNext(page);
    await payButton(page, lang).click();
    await expect(main(page).getByText(t.common.confirm.declinedTitle)).toBeVisible();
    // One deadline at a time: the bar of unpaid bookings leaves the checkout alone.
    await expect(page.getByRole("timer").filter({ visible: true })).toHaveCount(1);

    await page.reload();
    await expect(main(page).getByText(like(t.tickets.checkout.pendingNote))).toBeVisible();
    await payButton(page, lang).click();
    const id = await onBooking(page);
    expect(await amount(total(page, lang))).toBe(2 * each);

    const tickets = main(page).getByRole("article");
    await expect(tickets).toHaveCount(2);
    for (const ticket of await tickets.all()) {
      const code = ticket.getByRole("img");
      await expect(code).toHaveAttribute("src", /\/api\/app\/v1\/tickets\/[\w-]+\/qr\.svg(\?dpl=[\w-]+)?$/);
      expect(await code.evaluate((img: HTMLImageElement) => img.decode().then(() => img.naturalWidth))).toBeGreaterThan(0);
    }
    const calendar = main(page).getByRole("link", { name: t.tickets.order.addToCalendar });
    const file = await page.request.get((await calendar.getAttribute("href"))!);
    expect(file.headers()["content-type"]).toContain("text/calendar");
    const event = (await file.text()).replaceAll("\r\n ", "");
    expect(event).toContain("BEGIN:VEVENT");
    expect(event).toMatch(new RegExp(`^URL:.*/${lang}/bookings/tickets/${id}\\r$`, "m"));
    expect(event).toContain(lang === "ar" ? "X-WR-CALNAME:مقعد" : "X-WR-CALNAME:Maq3ad");

    await main(page).getByRole("button", { name: t.tickets.order.cancel.button }).click();
    await page.getByRole("dialog").getByRole("button", { name: t.tickets.order.cancel.confirm }).click();
    await expect(main(page).getByText(like(t.tickets.order.refunded))).toBeVisible();
    await expect(tickets.getByRole("img")).toHaveCount(0);

    const order = await (await page.request.get(`/api/app/v1/ticket-orders/${id}`)).json();
    expect(order).toMatchObject({ status: "cancelled", refundedMinor: 2 * each, canCancel: false });
    expect(errors).toEqual([]);
    expect(refusals).toEqual([]);
  });
}

test("seats chosen with a finger are the ones the server keeps", async ({ page, isMobile }, info) => {
  test.skip(!isMobile, "touch only");
  const match = await matchOnSale(page, place(info.project.name, 2));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openStadium(page, "ar", match.slug);
  await pickWithFinger(page, 2);
  const held = page.waitForResponse((r) => r.request().method() === "PUT" && r.url().endsWith("/hold"));
  await picker(page, "[data-action=confirm-seats]").tap();
  await picker(page, "[data-part=card] [data-action=toggle-seat]").tap();
  const hold = await (await held).json();
  expect(hold.seats).toHaveLength(2);
  await expect(basketCount(page)).toHaveText("2");
  await picker(page, "[data-part=card] [data-action=checkout]").tap();
  await onCheckout(page, "ar");
  expect(await amount(total(page, "ar"))).toBe(hold.pricing.totalMinor);
});

test("two visitors want the same seats: the slower one is told and gets others", async ({ page, browser }, info) => {
  const match = await matchOnSale(page, place(info.project.name, 3));
  const other = await (await browser.newContext()).newPage();
  await Promise.all([openStadium(page, "en", match.slug), openStadium(other, "en", match.slug)]);
  const seat = (visitor: typeof page) => picker(visitor, "[data-part=card] h2");
  // Both ask at the same moment, before either could see the other's basket.
  await Promise.all([page, other].map((visitor) => picker(visitor, "[data-action=best-overall]").click()));
  expect(await seat(page).textContent()).toBe(await seat(other).textContent());
  const wanted = await seat(page).textContent();
  await picker(other, "[data-part=card] [data-action=toggle-seat]").click();
  await expect(basketCount(other)).toHaveText("1");
  // The next look at the seats may take the button away first; either way the visitor is told.
  await picker(page, "[data-part=card] [data-action=toggle-seat]").click({ timeout: 2_000 }).catch(() => undefined);
  await expect(picker(page, "[data-part=toast]")).toBeVisible();
  await expect(basketCount(page)).toHaveText("0");

  while ((await main(page).locator(".sm").getAttribute("data-mode")) !== "stadium") {
    await picker(page, "[data-part=backBtn]").click();
  }
  await keepSeats(page);
  expect(await seat(page).textContent()).not.toBe(wanted);
  await other.context().close();
});

test("a seat of the list that somebody else takes is named, and fewer are not kept in silence", async ({ page, browser }, info) => {
  const { list } = texts.en.tickets;
  const match = await matchOnSale(page, place(info.project.name, 2));
  const [first, second] = await tickSeats(page, "en", match.slug, 2, true);
  const other = await browser.newContext({ extraHTTPHeaders: { "X-Maq3ad-Client": "e2e/1" } });
  expect((await other.request.post("/api/app/v1/auth/guest")).ok()).toBe(true);
  const held = await other.request.put(`/api/app/v1/matches/${match.id}/hold`, { data: { seats: [first!.seat] } });
  expect(held.ok()).toBe(true);
  // Whichever comes first, the next look at the seats or the server's refusal.
  await keepButton(page, "en").click();
  const told = main(page).getByRole("alert").filter({ hasText: first!.name });
  await expect(told).toBeVisible({ timeout: 15_000 });
  await expect(told).not.toContainText(second!.name);
  await expect(listBasket(page, "en")).toHaveCount(0);

  await main(page).getByRole("group").getByRole("checkbox", { checked: false, disabled: false }).last().focus();
  await page.keyboard.press("Space");
  await expect(told).toHaveCount(0);
  await keepButton(page, "en").click();
  await expect(page.getByText(list.held.two.replace("{n}", "2"))).toBeVisible();
  await expect(listBasket(page, "en")).toHaveCount(2);
  await other.request.delete(`/api/app/v1/matches/${match.id}/hold`);
  await other.close();
});

test("a basket changed in another tab is not confirmed until it was looked at", async ({ page }, info) => {
  const { checkout, errors, seatLine } = texts.ar.tickets;
  const refusals = watchApi(page);
  const paid: string[] = [];
  page.on("request", (request) => {
    if (/\/payments\/[\w-]+\/demo$/.test(request.url())) paid.push(request.url());
  });
  const match = await matchOnSale(page, place(info.project.name, 4));
  await openStadium(page, "ar", match.slug);
  await keepSeats(page, 2);
  await goToCheckout(page, "ar");
  const lines = main(page).getByRole("listitem").filter({ hasText: like(seatLine) });
  await expect(lines).toHaveCount(2);
  const before = await amount(payButton(page, "ar"));
  await fillCheckout(page, "ar");

  // The same visitor adds a seat in a second tab, by hand.
  const other = await page.context().newPage();
  await other.goto(`/ar/matches/${match.slug}/seats?view=list`);
  await expect(listBasket(other, "ar")).toHaveCount(2, { timeout: 30_000 });
  await tickSeats(other, "ar", match.slug, 1, true);
  await keepButton(other, "ar").click();
  await expect(listBasket(other, "ar")).toHaveCount(3);
  const hold = await (await page.request.get(`/api/app/v1/matches/${match.id}/hold`)).json();
  expect(hold.pricing.totalMinor).toBeGreaterThan(before);

  await payButton(page, "ar").click();
  const told = main(page).getByRole("group", { name: errors.holdChanged });
  await expect(told).toBeFocused();
  await expect(told).toContainText(checkout.changedTitle);
  await expect(lines).toHaveCount(3);
  expect(await amount(payButton(page, "ar"))).toBe(hold.pricing.totalMinor);
  expect(paid).toEqual([]);
  expect(refusals).toEqual(["POST /api/app/v1/ticket-orders 409"]);
  expect((await (await page.request.get("/api/app/v1/ticket-orders")).json()).total).toBe(0);

  await payButton(page, "ar").click();
  const id = await onBooking(page);
  const order = await (await page.request.get(`/api/app/v1/ticket-orders/${id}`)).json();
  expect(order).toMatchObject({ status: "confirmed", pricing: { totalMinor: hold.pricing.totalMinor } });
  expect(order.tickets).toHaveLength(3);
  expect(paid).toHaveLength(1);
  await other.close();
});

test("the list tells a cancelled booking from one that was given up, without asking about each", async ({ page }, info) => {
  const { common, tickets } = texts.en;
  const match = await matchOnSale(page, place(info.project.name, 5));
  for (const confirmed of [true, false]) {
    await openStadium(page, "en", match.slug);
    await keepSeats(page, 1);
    await goToCheckout(page, "en");
    await fillCheckout(page, "en");
    if (!confirmed) await refuseNext(page);
    await payButton(page, "en").click();
    if (!confirmed) await main(page).getByRole("link", { name: tickets.checkout.orderDetails }).click();
    await onBooking(page);
    await main(page).getByRole("button", { name: tickets.order.cancel.button }).click();
    await page.getByRole("dialog").getByRole("button", { name: tickets.order.cancel.confirm }).click();
    const title = confirmed ? tickets.order.cancelledTitle : tickets.order.incompleteTitle;
    await expect(main(page).getByText(title, { exact: true })).toBeVisible();
    const amounts = main(page).getByText(common.price.riyals);
    if (confirmed) await expect(amounts.first()).toBeAttached();
    else await expect(amounts).toHaveCount(0);
  }

  const single: string[] = [];
  page.on("request", (request) => {
    if (/\/(ticket-orders|pitch-bookings)\/[\w-]+$/.test(request.url())) single.push(request.url());
  });
  await page.goto("/en/bookings?tab=past");
  const rows = main(page).getByRole("article");
  await expect(rows).toHaveCount(2);
  const cancelled = rows.filter({ hasText: common.bookingStatus.cancelled });
  const givenUp = rows.filter({ hasText: common.bookingStatus.expired });
  await expect(cancelled.getByText(common.price.riyals)).toHaveCount(1);
  await expect(givenUp).toHaveCount(1);
  await expect(givenUp.getByText(common.price.riyals)).toHaveCount(0);
  expect(single).toEqual([]);
});

test("a checkout without a visitor asks the server nothing it would refuse", async ({ page }, info) => {
  const errors = watchErrors(page);
  const match = await matchOnSale(page, place(info.project.name, 0));
  await page.goto(`/en/checkout/tickets/${match.slug}`);
  await expect(main(page).getByText(texts.en.tickets.checkout.nothingTitle)).toBeVisible();
  expect(errors).toEqual([]);
});

test("every match is shown the way the server sells it", async ({ page }) => {
  await page.goto("/en/matches");
  const matches = await season(page);
  const { status } = texts.en.matches;
  for (const match of matches) {
    const card = main(page).locator(`a[href$="/matches/${match.slug}"]`).filter({ visible: true });
    await expect(card.first(), match.slug).toBeVisible();
    if (match.salesStatus !== "onSale") {
      await expect(card.first(), match.slug).toContainText(status[match.salesStatus as keyof typeof status]);
    }
  }
  const closed = matches.find((match) => match.salesStatus === "scheduled");
  if (closed) {
    await page.goto(`/en/matches/${closed.slug}/seats`);
    await expect(main(page).getByText(texts.en.tickets.seats.closedTitle)).toBeVisible();
    await expect(main(page).locator("canvas")).toHaveCount(0);
  }
});

test("an account's limit of seats counts what it has already ordered", async ({ page }, info) => {
  const match = await matchOnSale(page, place(info.project.name, 4));
  await openStadium(page, "en", match.slug);
  await keepSeats(page, 6);
  await goToCheckout(page, "en");
  await fillCheckout(page, "en");
  await payButton(page, "en").click();
  await onBooking(page);
  await openStadium(page, "en", match.slug);
  await picker(page, "[data-action=best-overall]").click();
  await picker(page, "[data-part=card] [data-action=toggle-seat]").click();
  await expect(picker(page, "[data-part=toast]")).toContainText("already booked 6");
  await expect(basketCount(page)).toHaveText("0");
});

test("a booking and its codes are for the visitor who made it alone", async ({ page, browser }, info) => {
  const { order } = texts.en.tickets;
  const match = await matchOnSale(page, place(info.project.name, 1));
  await openStadium(page, "en", match.slug);
  await keepSeats(page);
  await goToCheckout(page, "en");
  await fillCheckout(page, "en");
  await payButton(page, "en").click();
  const id = await onBooking(page);
  const code = await main(page).getByRole("article").getByRole("img").getAttribute("src");

  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(`/en/bookings/tickets/${id}`);
  await expect(main(stranger).getByText(order.signInTitle)).toBeVisible();
  expect((await stranger.request.get(code!)).status()).toBe(401);
  await stranger.request.post("/api/app/v1/auth/guest", { headers: { "X-Maq3ad-Client": "e2e/1" } });
  await stranger.reload();
  await expect(main(stranger).getByText(order.notFoundTitle)).toBeVisible();
  expect((await stranger.request.get(code!)).status()).toBe(404);
  await stranger.context().close();
});

test("close to kick-off a booking cannot be cancelled, which is said before paying", async ({ page }) => {
  const match = await matchSoon(page);
  test.skip(!match, "no match on sale within two days");
  await openStadium(page, "en", match!.slug);
  await keepSeats(page);
  await goToCheckout(page, "en");
  await expect(main(page).getByText(texts.en.common.cancellation.closedTitle)).toBeVisible();
  await fillCheckout(page, "en");
  await payButton(page, "en").click();
  await onBooking(page);
  await expect(main(page).getByText(like(texts.en.tickets.order.cancel.closed))).toBeVisible();
  await expect(main(page).getByRole("button", { name: texts.en.tickets.order.cancel.button })).toHaveCount(0);
});

test("seats kept from the list, with the keyboard, are the same basket", async ({ page }, info) => {
  const match = await matchOnSale(page, place(info.project.name, 0));
  await tickSeats(page, "en", match.slug, 1, true);
  await keepButton(page, "en").focus();
  await page.keyboard.press("Enter");
  await expect(listBasket(page, "en")).toHaveCount(1);
  await main(page).getByRole("button", { name: texts.en.tickets.seats.as3d }).click();
  await stadiumReady(page);
  await expect(basketCount(page)).toHaveText("1");
});
