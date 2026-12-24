using System.Text.Json.Nodes;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Payments;
using Maq3ad.Platform.Api.Tests.Harness;
using Maq3ad.Platform.Api.Ticketing;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Tests.Ticketing;

/// <summary>From the hold to the paid tickets.</summary>
public sealed class OrderTests(TicketingApp app) : IClassFixture<TicketingApp>
{
    [Fact]
    public async Task The_whole_hold_becomes_an_order_that_awaits_payment()
    {
        var match = await app.MatchAsync();
        var guest = await app.GuestAsync();

        var order = await app.OrderAsync(guest, match, TicketingApp.FirstClass, 0);

        Assert.Equal(("pendingPayment", 1), (order.Status, order.Version));
        Assert.Matches("^MQ-[0-9A-Z]{4}-[0-9A-Z]{4}$", order.Code);
        Assert.Equal([0, TicketingApp.FirstClass], order.Seats.Select(line => line.Seat));
        Assert.Equal(new Pricing(160_000, 8_000, 168_000, "SAR"), order.Pricing);
        Assert.Equal(new Contact("Mona Example", "+201001234567"), order.Contact);
        Assert.Equal(("demo", "pending", 168_000L, 0), (order.Payment!.Provider, order.Payment.Status, order.Payment.AmountMinor, order.Payment.Attempts));
        Assert.InRange(order.PaymentDueAt!.Value - order.ServerTime, TimeSpan.FromMinutes(4.9), TimeSpan.FromMinutes(5));
        Assert.Empty(order.Tickets);
        Assert.True(order.CanCancel);
        Assert.Equal((0L, null, null), (order.RefundableMinor, order.RefundedMinor, order.ChangeNotice));
        (await guest.GetAsync($"matches/{match}/hold")).Expect(204);
        Assert.All(await app.LiveClaimsAsync(match), claim => Assert.Equal((order.Id, order.PaymentDueAt), (claim.OrderId!.Value, TicketingApp.Sent(claim.ExpiresAt))));
        var consents = await app.DbAsync(db => db.ConsentRecords.Where(row => row.SubjectId == order.Id).Select(row => row.Kind).ToListAsync());
        Assert.Equal(["adult", "terms"], consents.Order());
    }

    [Fact]
    public async Task Paying_confirms_the_order_and_issues_the_tickets()
    {
        var match = await app.MatchAsync();
        var guest = await app.GuestAsync();
        var order = await app.OrderAsync(guest, match, 1, 2, 3);

        var paid = (await app.PayAsync(guest, order)).Read<DemoPaymentResponse>();

        Assert.Equal(new PaymentSubjectState("tickets", order.Id, "confirmed"), paid.Subject);
        var after = await app.FindAsync(guest, order.Id);
        Assert.Equal(("confirmed", "succeeded", null), (after.Status, after.Payment!.Status, after.PaymentDueAt));
        Assert.Equal([1, 2, 3], after.Tickets.Select(ticket => ticket.Seat.Seat));
        Assert.All(after.Tickets, ticket => Assert.Equal(("valid", null), (ticket.Status, ticket.UsedAt)));
        Assert.All(after.Tickets, ticket => Assert.Matches("^TK-[0-9A-Z]{4}-[0-9A-Z]{4}$", ticket.Code));
        Assert.Equal((true, 126_000L), (after.CanCancel, after.RefundableMinor));
        Assert.All(await app.LiveClaimsAsync(match), claim => Assert.Null(claim.ExpiresAt));

        // Sold is sold: no deadline takes it back.
        app.Clock.Advance(TimeSpan.FromHours(1));
        await app.ExpireAsync();
        Assert.Equal(3, (await app.LiveClaimsAsync(match)).Count);
    }

    [Fact]
    public async Task A_declined_payment_leaves_the_order_payable()
    {
        var match = await app.MatchAsync();
        var guest = await app.GuestAsync();
        var order = await app.OrderAsync(guest, match, 1);

        Assert.True((await app.PayAsync(guest, order, "decline")).Read<DemoPaymentResponse>().Declined);

        var declined = await app.FindAsync(guest, order.Id);
        Assert.Equal(("pendingPayment", order.PaymentDueAt, 1), (declined.Status, declined.PaymentDueAt, declined.Payment!.Attempts));
        (await app.PayAsync(guest, order)).Expect(200);
        Assert.Equal("confirmed", (await app.FindAsync(guest, order.Id)).Status);
    }

    [Fact]
    public async Task After_the_deadline_the_order_is_over_whether_or_not_the_worker_ran()
    {
        var match = await app.MatchAsync();
        var (guest, other) = (await app.GuestAsync(), await app.GuestAsync());
        var order = await app.OrderAsync(guest, match, 1, 2);
        app.Clock.Advance(TimeSpan.FromMinutes(5.1));

        var late = await app.FindAsync(guest, order.Id);
        Assert.Equal(("expired", false, "cancelled"), (late.Status, late.CanCancel, late.Payment!.Status));
        (await app.PayAsync(guest, order)).ExpectProblem(409, "payment_expired");
        (await app.CancelAsync(guest, order.Id)).ExpectProblem(409, "order_not_cancellable");
        (await app.HoldAsync(other, match, 1)).Expect(200);

        await app.ExpireAsync();

        var after = await app.FindAsync(guest, order.Id);
        Assert.Equal(("expired", "cancelled"), (after.Status, after.Payment!.Status));
        (await app.PayAsync(guest, order)).ExpectProblem(409, "payment_expired");
        Assert.Equal([(1, (Guid?)other.UserId)], (await app.LiveClaimsAsync(match)).Select(claim => (claim.Seat, claim.UserId)));
        Assert.Equal(["pendingPayment", "expired"], await StepsAsync(order.Id));
    }

    [Fact]
    public async Task The_same_request_gives_the_same_order_and_another_one_does_not()
    {
        var match = await app.MatchAsync();
        var guest = await app.GuestAsync();
        (await app.HoldAsync(guest, match, 1)).Expect(200);
        var requestId = TestClient.NewRequestId();

        var first = (await app.PlaceAsync(guest, match, requestId)).Read<TicketOrderInfo>(201);
        var again = (await app.PlaceAsync(guest, match, requestId)).Read<TicketOrderInfo>(201);

        Assert.Equal(first.Id, again.Id);
        (await app.PlaceAsync(guest, match, requestId, new { name = "Somebody Else", phone = "+201001234567" }))
            .ExpectProblem(409, "request_mismatch");
        (await app.PlaceAsync(guest, match)).ExpectProblem(409, "hold_not_found");
    }

    /// <summary>
    /// The basket was changed in another tab while the checkout showed the old one: nobody is charged
    /// an amount that was not on the button.
    /// </summary>
    [Fact]
    public async Task An_order_is_for_the_seats_and_the_total_the_customer_saw_or_not_at_all()
    {
        var match = await app.MatchAsync();
        var guest = await app.GuestAsync();
        var seen = Summary.Of((await app.HoldAsync(guest, match, 1, 2)).Read<TicketHold>());
        var requestId = TestClient.NewRequestId();

        // One seat more, one less, and another one for the same price.
        foreach (var seats in new int[][] { [1, 2, 3], [2], [1, 4] })
        {
            var now = (await app.HoldAsync(guest, match, seats)).Read<TicketHold>();
            var refused = (await app.PlaceAsync(guest, match, seen, requestId)).ExpectProblem(409, "hold_changed");
            Assert.Equal(seats, refused.Params!["seats"].EnumerateArray().Select(seat => seat.GetInt32()));
            Assert.Equal(now.Pricing.TotalMinor, refused.Params["totalMinor"].GetInt64());
        }

        Assert.False(await app.DbAsync(db => db.TicketOrders.AnyAsync(order => order.MatchId == match)));
        Assert.False(await app.DbAsync(db => db.ConsentRecords.AnyAsync(row => row.UserId == guest.UserId && row.Source == ConsentSources.Tickets)));
        var kept = (await guest.GetAsync($"matches/{match}/hold")).Read<TicketHold>();
        Assert.Equal([1, 4], kept.Seats.Select(line => line.Seat));

        // Once the customer has looked again it goes through, and the order of the numbers means nothing.
        var order = (await app.PlaceAsync(guest, match, new Summary([4, 1], kept.Pricing.TotalMinor), requestId)).Read<TicketOrderInfo>(201);
        Assert.Equal([1, 4], order.Seats.Select(line => line.Seat));
        Assert.Equal(kept.Pricing, order.Pricing);
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(1)]
    public async Task The_same_seats_for_another_total_are_not_ordered(int difference)
    {
        var match = await app.MatchAsync();
        var guest = await app.GuestAsync();
        var seen = Summary.Of((await app.HoldAsync(guest, match, 1, 2)).Read<TicketHold>());

        var refused = (await app.PlaceAsync(guest, match, seen with { TotalMinor = seen.TotalMinor + difference }))
            .ExpectProblem(409, "hold_changed");

        Assert.Equal(84_000, refused.Params!["totalMinor"].GetInt64());
        (await app.PlaceAsync(guest, match, seen)).Expect(201);
    }

    /// <summary>A lost answer is asked for again, however the basket looks by then.</summary>
    [Fact]
    public async Task Repeating_a_request_gives_its_order_although_there_is_another_basket()
    {
        var match = await app.MatchAsync();
        var guest = await app.GuestAsync();
        var seen = Summary.Of((await app.HoldAsync(guest, match, 1, 2)).Read<TicketHold>());
        var requestId = TestClient.NewRequestId();
        var order = (await app.PlaceAsync(guest, match, seen, requestId)).Read<TicketOrderInfo>(201);
        (await app.HoldAsync(guest, match, 5)).Expect(200);

        var again = (await app.PlaceAsync(guest, match, seen with { Seats = [2, 1] }, requestId)).Read<TicketOrderInfo>(201);

        Assert.Equal((order.Id, order.Pricing), (again.Id, again.Pricing));
        Assert.Equal([5], (await app.SeatsAsync(guest, match)).State.Mine.Held);
        // The id belongs to those seats and that amount.
        (await app.PlaceAsync(guest, match, new Summary([5], 42_000), requestId)).ExpectProblem(409, "request_mismatch");
        (await app.PlaceAsync(guest, match, seen with { TotalMinor = 42_000 }, requestId)).ExpectProblem(409, "request_mismatch");
    }

    [Theory]
    [InlineData("null", "84000", "seats", "required")]
    [InlineData("[]", "84000", "seats", "invalid")]
    [InlineData("[1,1,2]", "84000", "seats", "invalid")]
    [InlineData("[1,-2]", "84000", "seats", "invalid")]
    [InlineData("[1,2]", "null", "totalMinor", "required")]
    [InlineData("[1,2]", "0", "totalMinor", "invalid")]
    [InlineData("[1,2]", "-84000", "totalMinor", "invalid")]
    public async Task The_summary_is_a_part_of_every_order(string seats, string totalMinor, string field, string code)
    {
        var match = await app.MatchAsync();
        var guest = await app.GuestAsync();
        (await app.HoldAsync(guest, match, 1, 2)).Expect(200);

        (await guest.PostAsync("ticket-orders", new
        {
            matchId = match,
            requestId = TestClient.NewRequestId(),
            seats = JsonNode.Parse(seats),
            totalMinor = JsonNode.Parse(totalMinor),
            contact = TicketingApp.Contact,
            acceptance = TicketingApp.Acceptance,
        })).ExpectInvalid(field, code);

        Assert.Equal([1, 2], (await app.SeatsAsync(guest, match)).State.Mine.Held);
    }

    [Fact]
    public async Task Without_a_live_hold_there_is_no_order()
    {
        var match = await app.MatchAsync();
        var guest = await app.GuestAsync();
        (await app.PlaceAsync(guest, match)).ExpectProblem(409, "hold_not_found");
        (await app.HoldAsync(guest, match, 1)).Expect(200);
        app.Clock.Advance(TimeSpan.FromMinutes(10.1));
        (await app.PlaceAsync(guest, match)).ExpectProblem(409, "hold_expired");
        (await app.PlaceAsync(guest, Guid.NewGuid())).ExpectProblem(409, "hold_not_found");
    }

    [Fact]
    public async Task What_a_request_must_contain()
    {
        var match = await app.MatchAsync();
        var guest = await app.GuestAsync();
        (await app.HoldAsync(guest, match, 1)).Expect(200);
        var requestId = TestClient.NewRequestId();

        var (seats, totalMinor) = (new[] { 1 }, 42_000);

        (await guest.PostAsync("ticket-orders", new { requestId, seats, totalMinor, contact = TicketingApp.Contact, acceptance = TicketingApp.Acceptance }))
            .ExpectInvalid("matchId", "required");
        (await guest.PostAsync("ticket-orders", new { matchId = match, seats, totalMinor, contact = TicketingApp.Contact, acceptance = TicketingApp.Acceptance }))
            .ExpectInvalid("requestId");
        (await app.PlaceAsync(guest, match, contact: new { name = "Mona", phone = "12" })).ExpectInvalid("contact.phone", "invalid_phone");
        (await app.PlaceAsync(guest, match, contact: new { name = " ", phone = "+201001234567" })).ExpectInvalid("contact.name");
        (await guest.PostAsync("ticket-orders", new { matchId = match, requestId, seats, totalMinor, contact = TicketingApp.Contact }))
            .ExpectInvalid("acceptance", "required");
        (await guest.PostAsync("ticket-orders", new { matchId = match, requestId, seats, totalMinor, contact = TicketingApp.Contact, acceptance = new { terms = false, termsVersion = "2026-12-24.2" } }))
            .ExpectInvalid("acceptance.terms");
        (await guest.PostAsync("ticket-orders", new { matchId = match, requestId, seats, totalMinor, contact = TicketingApp.Contact, acceptance = new { terms = true, termsVersion = "2020-01" } }))
            .ExpectProblem(409, "terms_outdated");
        // None of the refusals cost the customer the seat.
        (await app.PlaceAsync(guest, match)).Expect(201);
    }

    [Fact]
    public async Task A_basket_may_be_completed_after_sales_closed()
    {
        var match = await app.MatchAsync(salesCloseIn: TimeSpan.FromMinutes(3));
        var guest = await app.GuestAsync();
        (await app.HoldAsync(guest, match, 1)).Expect(200);
        app.Clock.Advance(TimeSpan.FromMinutes(4));

        var order = (await app.PlaceAsync(guest, match)).Read<TicketOrderInfo>(201);
        (await app.PayAsync(guest, order)).Expect(200);
    }

    [Fact]
    public async Task Another_customers_order_and_ticket_do_not_exist()
    {
        var match = await app.MatchAsync();
        var (owner, other) = (await app.GuestAsync(), await app.MemberAsync());
        var order = await app.BuyAsync(owner, match, 1);
        var body = new { requestId = TestClient.NewRequestId() };

        foreach (var answer in new[]
        {
            await other.GetAsync($"ticket-orders/{order.Id}"),
            await other.PostAsync($"ticket-orders/{order.Id}/cancel", body),
            await other.PostAsync($"ticket-orders/{order.Id}/accept-change", body),
            await other.GetAsync($"tickets/{order.Tickets[0].Id}/qr.svg"),
        })
        {
            answer.ExpectProblem(404, "not_found");
        }

        Assert.Equal(0, (await other.GetAsync("ticket-orders")).Read<Paged<TicketOrderInfo>>().Total);
        (await app.Visitor().GetAsync($"tickets/{order.Tickets[0].Id}/qr.svg")).ExpectProblem(401, "unauthenticated");
    }

    [Fact]
    public async Task Orders_are_listed_newest_first_in_pages()
    {
        var guest = await app.GuestAsync();
        var placed = new List<Guid>();
        for (var i = 0; i < 3; i++)
        {
            placed.Add((await app.OrderAsync(guest, await app.MatchAsync(), 1)).Id);
            app.Clock.Advance(TimeSpan.FromSeconds(1));
        }

        var first = (await guest.GetAsync("ticket-orders?pageSize=2")).Read<Paged<TicketOrderInfo>>();
        var second = (await guest.GetAsync("ticket-orders?pageSize=2&page=2")).Read<Paged<TicketOrderInfo>>();

        Assert.Equal((3, 2), (first.Total, first.PageSize));
        Assert.Equal(placed.AsEnumerable().Reverse(), first.Items.Concat(second.Items).Select(order => order.Id));
    }

    /// <summary>AT-3: the code carries a signed id. No name, no phone, not even the seat.</summary>
    [Fact]
    public async Task AT3_the_qr_code_is_an_uncached_picture_for_the_owner()
    {
        var match = await app.MatchAsync();
        var guest = await app.GuestAsync();
        var order = await app.BuyAsync(guest, match, 1);

        var answer = await guest.GetAsync($"tickets/{order.Tickets[0].Id}/qr.svg");

        answer.Expect(200);
        Assert.Equal("image/svg+xml", answer.Message.Content.Headers.ContentType!.MediaType);
        Assert.True(answer.Message.Headers.CacheControl!.NoStore);
        Assert.StartsWith("<svg", answer.Body.TrimStart());
        Assert.DoesNotContain("<script", answer.Body);
        Assert.DoesNotContain("Mona", answer.Body);
    }

    /// <summary>AT-5: what was agreed at purchase does not follow later changes.</summary>
    [Fact]
    public async Task AT5_an_order_keeps_its_prices_policy_and_terms()
    {
        var match = await app.MatchAsync();
        var guest = await app.GuestAsync();
        var order = await app.BuyAsync(guest, match, 0);
        await app.DbAsync(db => db.Matches.Where(row => row.Id == match).SelectMany(row => row.Prices)
            .ExecuteUpdateAsync(set => set.SetProperty(price => price.PriceMinor, 999_000)));

        var after = await app.FindAsync(guest, order.Id);

        Assert.Equal((order.Pricing, "2026-12-24.2"), (after.Pricing, after.TermsVersion));
        Assert.Equal(order.Seats, after.Seats);
        var row = await app.DbAsync(db => db.TicketOrders.SingleAsync(entity => entity.Id == order.Id));
        Assert.Equal((5m, 48, 40_000L, 2_000L), (row.FeeRatePercent, row.CancelUntilHoursBefore, row.SubtotalMinor, row.FeesMinor));
    }

    [Fact]
    public async Task In_demo_mode_nothing_a_person_typed_is_stored()
    {
        await using var demo = new DemoTicketingApp();
        await ((IAsyncLifetime)demo).InitializeAsync();
        var guest = await demo.GuestAsync();
        var match = await demo.MatchAsync();

        var order = await demo.OrderAsync(guest, match, 1);
        (await demo.CancelAsync(guest, order.Id, reason: "Mona changed her mind")).Expect(200);

        Assert.Contains(order.Contact.Name, new[] { "Guest", "Visitor", "Fan", "Player" });
        Assert.StartsWith("+447700900", order.Contact.Phone);

        var version = await demo.DbAsync(db => db.TicketOrders.Where(row => row.Id == order.Id).Select(row => row.Version).SingleAsync());
        (await (await demo.StaffAsync(StaffRoles.Staff)).PatchAsync(
            $"ticket-orders/{order.Id}/contact", new { name = "Mona Corrected", phone = "+201001234567", version })).Expect(200);
        Assert.StartsWith("+447700900", (await demo.FindAsync(guest, order.Id)).Contact.Phone);
        Assert.Empty(await demo.FindTextAsync("Mona"));
        Assert.Empty(await demo.FindTextAsync("1001234567"));
    }

    private Task<List<string>> StepsAsync(Guid orderId) => app.DbAsync(db =>
        db.Set<OrderEvent>().Where(entry => entry.OrderId == orderId).OrderBy(entry => entry.Id).Select(entry => entry.To).ToListAsync());

    private sealed class DemoTicketingApp() : TicketingApp(Settings())
    {
        private static TestAppSettings Settings()
        {
            var settings = new TestAppSettings();
            settings.Values["Demo:Enabled"] = "true";
            return settings;
        }
    }
}
