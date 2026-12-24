using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Tests.Harness;
using Maq3ad.Platform.Api.Ticketing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Ticketing;

/// <summary>Ticket orders in the staff panel.</summary>
public sealed class PanelOrderTests(TicketingApp app) : IClassFixture<TicketingApp>
{
    [Fact]
    public async Task Orders_are_found_by_reference_ticket_name_and_phone()
    {
        var staff = await app.StaffAsync(StaffRoles.Staff);
        var guest = await app.GuestAsync();
        var match = await app.MatchAsync();
        (await app.HoldAsync(guest, match, 1)).Expect(200);
        var order = (await app.PlaceAsync(guest, match, contact: new { name = "هالة 100% مثال", phone = "+201112223334" })).Read<TicketOrderInfo>(201);
        (await app.PayAsync(guest, order)).Expect(200);
        order = await app.FindAsync(guest, order.Id);
        await app.BuyAsync(await app.GuestAsync(), match, 5);

        foreach (var text in new[]
        {
            order.Code, order.Code.ToLowerInvariant().Replace("-", ""), order.Tickets[0].Code, "هالة", "100%", "01112223334", "3334",
        })
        {
            var found = await SearchAsync(staff, new { q = text });
            Assert.True(found.Items.Count == 1 && found.Items[0].Id == order.Id, $"'{text}' found {found.Items.Count} orders.");
        }

        Assert.Empty((await SearchAsync(staff, new { q = "%" + "nobody" })).Items);
        Assert.Equal(2, (await SearchAsync(staff, new { matchId = match })).Total);
        Assert.Equal(("هالة 100% مثال", false), (
            (await SearchAsync(staff, new { q = order.Code })).Items[0].Customer!.Name,
            (await SearchAsync(staff, new { q = order.Code })).Items[0].Customer!.PhoneMasked.Contains("1112223334", StringComparison.Ordinal)));
    }

    /// <summary>
    /// The list shows the last four digits. If any other part of the number matched too, trying one
    /// digit after the other would spell out all of it without the audited reveal.
    /// </summary>
    [Fact]
    public async Task A_phone_number_is_found_whole_or_by_the_digits_on_display_only()
    {
        var staff = await app.StaffAsync(StaffRoles.Staff);
        var guest = await app.GuestAsync();
        var match = await app.MatchAsync();
        (await app.HoldAsync(guest, match, 1)).Expect(200);
        var order = (await app.PlaceAsync(guest, match, contact: new { name = "Nadia Example", phone = "+201157640908" })).Read<TicketOrderInfo>(201);

        foreach (var text in new[]
        {
            "0908", "٠٩٠٨", "09 08", "01157640908", "0115 764 0908", "٠١١٥٧٦٤٠٩٠٨", "+201157640908", "00201157640908", "201157640908",
        })
        {
            Assert.True((await FoundAsync(text)).SequenceEqual([order.Id]), $"'{text}' did not find the order.");
        }

        // Every text has a 0 or a 1, which reference codes never contain, so none can match one by chance.
        foreach (var text in new[]
        {
            // Four digits from elsewhere, the shown ones with one or more before them, all but one, too few.
            "7640", "2011", "+2011", "0115", "1157", "40908", "640908", "57640908", "1157640908", "0115764090", "20115764090", "908", "08",
            // Wildcards of the database are plain characters.
            "%40908", "_0908", "4%08",
        })
        {
            Assert.True((await FoundAsync(text)).Count == 0, $"'{text}' found the order.");
        }

        async Task<List<Guid>> FoundAsync(string text) =>
            [.. (await SearchAsync(staff, new { q = text, matchId = match })).Items.Select(item => item.Id)];
    }

    [Fact]
    public async Task Statuses_filter_by_what_is_true_now()
    {
        var staff = await app.StaffAsync(StaffRoles.Staff);
        var guest = await app.GuestAsync();
        var match = await app.MatchAsync();
        await app.BuyAsync(guest, match, 1);
        await app.OrderAsync(guest, match, 2);
        Assert.Equal(1, (await SearchAsync(staff, new { matchId = match, status = new[] { "pendingPayment" } })).Total);
        app.Clock.Advance(TimeSpan.FromMinutes(6));

        Assert.Equal(0, (await SearchAsync(staff, new { matchId = match, status = new[] { "pendingPayment" } })).Total);
        Assert.Equal("expired", Assert.Single((await SearchAsync(staff, new { matchId = match, status = new[] { "expired" } })).Items).Status);
        Assert.Equal(2, (await SearchAsync(staff, new { matchId = match, status = new[] { "expired", "confirmed" } })).Total);
        (await staff.PostAsync("ticket-orders/search", new { status = new[] { "lost" } })).ExpectInvalid("status");
    }

    [Fact]
    public async Task Staff_cancel_with_a_reason_at_any_time_and_everything_is_paid_back()
    {
        var staff = await app.StaffAsync(StaffRoles.Staff);
        var guest = await app.GuestAsync();
        var match = await app.MatchAsync(kickoffIn: TimeSpan.FromHours(3));
        var order = await app.BuyAsync(guest, match, 1, 2);
        var detail = (await staff.GetAsync($"ticket-orders/{order.Id}")).Read<OrderView>();
        Assert.Equal((84_000L, 2, "succeeded"), (detail.RefundableMinor, detail.SeatLines.Count, detail.Payment.Status));
        var body = new { reason = "Seats are damaged", version = detail.Version, requestId = TestClient.NewRequestId() };

        (await CancelAsync(staff, order.Id, body with { reason = " " })).ExpectInvalid("reason");
        (await CancelAsync(staff, order.Id, body with { version = 99 })).ExpectProblem(409, "version_conflict");
        var cancelled = (await CancelAsync(staff, order.Id, body)).Read<OrderView>();
        (await CancelAsync(staff, order.Id, body)).Expect(200);
        (await CancelAsync(staff, order.Id, body with { requestId = TestClient.NewRequestId(), version = cancelled.Version }))
            .ExpectProblem(409, "order_not_cancellable");

        Assert.Equal(("cancelled", 84_000L, "refunded"), (cancelled.Status, cancelled.RefundedMinor!.Value, cancelled.Payment.Status));
        Assert.Equal(
            [("pendingPayment", "customer", null, null), ("confirmed", "system", null, null), ("cancelled", "staff", "Test staff", "Seats are damaged")],
            cancelled.History.Select(entry => (entry.To, entry.Actor, entry.ActorName, entry.Reason)));
        var seen = await app.FindAsync(guest, order.Id);
        Assert.Equal(("cancelledByStaff", "Seats are damaged"), (seen.ChangeNotice!.Kind, seen.ChangeNotice.Reason));
        Assert.Empty(await app.LiveClaimsAsync(match));
        Assert.Equal([("ticketOrder.cancel", order.Code)], await AuditAsync(staff));
        Assert.Equal("2 seats, 840.00 SAR refunded", await app.DbAsync(db =>
            db.AuditEntries.Where(entry => entry.ActorId == staff.UserId).Select(entry => entry.Summary).SingleAsync()));
    }

    [Fact]
    public async Task Tickets_that_were_used_have_to_be_acknowledged_before_cancelling()
    {
        var staff = await app.StaffAsync(StaffRoles.Staff);
        var guest = await app.GuestAsync();
        var match = await app.MatchAsync(kickoffIn: TimeSpan.FromHours(2));
        var order = await app.BuyAsync(guest, match, 1, 2, 3);
        Assert.Equal(0, (await ViewAsync()).UsedTickets);
        foreach (var ticket in order.Tickets.Take(2))
        {
            (await staff.PostAsync("check-in", new { code = ticket.Code, matchId = match })).Expect(200);
        }

        var detail = await ViewAsync();
        Assert.Equal((2, 126_000L), (detail.UsedTickets, detail.RefundableMinor));
        var body = new { reason = "Floodlights failed", version = detail.Version, requestId = TestClient.NewRequestId(), acknowledgeUsed = (bool?)null };

        foreach (var silent in new bool?[] { null, false })
        {
            var refused = (await CancelAsync(staff, order.Id, body with { acknowledgeUsed = silent })).ExpectProblem(409, "tickets_used");
            Assert.Equal(2, refused.Params!["used"].GetInt32());
        }

        var kept = await app.FindAsync(guest, order.Id);
        Assert.Equal(("confirmed", "succeeded", null), (kept.Status, kept.Payment!.Status, kept.RefundedMinor));

        // The refusal spent nothing: the same intent goes on with the acknowledgement, once.
        var cancelled = (await CancelAsync(staff, order.Id, body with { acknowledgeUsed = true })).Read<OrderView>();
        (await CancelAsync(staff, order.Id, body with { acknowledgeUsed = true })).Expect(200);

        Assert.Equal(("cancelled", 126_000L, 2), (cancelled.Status, cancelled.RefundedMinor!.Value, cancelled.UsedTickets));
        Assert.Equal(["3 seats, 1260.00 SAR refunded, 2 tickets already used"], await app.DbAsync(db => db.AuditEntries
            .Where(entry => entry.ActorId == staff.UserId && entry.Action == "ticketOrder.cancel").Select(entry => entry.Summary).ToListAsync()));

        async Task<OrderView> ViewAsync() => (await staff.GetAsync($"ticket-orders/{order.Id}")).Read<OrderView>();
    }

    /// <summary>The panel may show an order from before the scan: what was read then does not count as knowing.</summary>
    [Fact]
    public async Task A_ticket_used_after_the_order_was_opened_is_noticed()
    {
        var staff = await app.StaffAsync(StaffRoles.Staff);
        var match = await app.MatchAsync(kickoffIn: TimeSpan.FromHours(2));
        var order = await app.BuyAsync(await app.GuestAsync(), match, 1);
        var version = (await staff.GetAsync($"ticket-orders/{order.Id}")).Read<OrderView>().Version;
        (await staff.PostAsync("check-in", new { code = order.Tickets[0].Code, matchId = match })).Expect(200);

        (await CancelAsync(staff, order.Id, new { reason = "Asked by phone", version, requestId = TestClient.NewRequestId() }))
            .ExpectProblem(409, "tickets_used");
    }

    [Fact]
    public async Task Looking_at_a_phone_number_is_recorded()
    {
        var staff = await app.StaffAsync(StaffRoles.Staff);
        var order = await app.BuyAsync(await app.GuestAsync(), await app.MatchAsync(), 1);
        Assert.DoesNotContain("1001234567", (await staff.GetAsync($"ticket-orders/{order.Id}")).Body);

        var answer = await staff.PostAsync($"ticket-orders/{order.Id}/reveal-phone");

        Assert.Equal("+201001234567", answer.Read<RevealedPhone>().Phone);
        Assert.True(answer.Message.Headers.CacheControl!.NoStore);
        Assert.Equal([("ticketOrder.revealPhone", order.Code)], await AuditAsync(staff));
        Assert.DoesNotContain(await app.FindTextAsync("1001234567"), place => place.StartsWith("AuditEntries", StringComparison.Ordinal));
        (await staff.PostAsync($"ticket-orders/{Guid.NewGuid()}/reveal-phone")).ExpectProblem(404, "not_found");
    }

    [Fact]
    public async Task Staff_correct_the_contact_of_an_order_when_its_customer_asks()
    {
        var staff = await app.StaffAsync(StaffRoles.Staff);
        var guest = await app.GuestAsync();
        var match = await app.MatchAsync();
        (await app.HoldAsync(guest, match, 1, 2)).Expect(200);
        var order = (await app.PlaceAsync(guest, match, contact: new { name = "Typo Wrongname", phone = "+201157640901" })).Read<TicketOrderInfo>(201);
        (await app.PayAsync(guest, order)).Expect(200);
        var before = await app.FindAsync(guest, order.Id);
        var picture = (await guest.GetAsync($"tickets/{before.Tickets[0].Id}/qr.svg")).Body;
        var seen = (await staff.GetAsync($"ticket-orders/{order.Id}")).Read<OrderView>();

        var requests = await RectificationsAsync();

        var corrected = (await CorrectAsync(staff, order.Id, "  Right Rightname ", "0115 764 0902", seen.Version)).Read<OrderView>();

        Assert.Equal(("Right Rightname", "••• ••• 0902", seen.Version + 1), (corrected.Customer!.Name, corrected.Customer.PhoneMasked, corrected.Version));
        Assert.Equal(seen.History, corrected.History);
        var after = await app.FindAsync(guest, order.Id);
        Assert.Equal(new Contact("Right Rightname", "+201157640902"), after.Contact);
        Assert.Equal((before.Status, before.Pricing, before.CanCancel), (after.Status, after.Pricing, after.CanCancel));
        Assert.Equal(before.Tickets, after.Tickets);
        Assert.Equal(picture, (await guest.GetAsync($"tickets/{before.Tickets[0].Id}/qr.svg")).Body);

        foreach (var (text, found) in new[] { ("01157640902", 1), ("0902", 1), ("Rightname", 1), ("01157640901", 0), ("0901", 0), ("Wrongname", 0) })
        {
            Assert.Equal(found, (await SearchAsync(staff, new { q = text, matchId = match })).Total);
        }

        Assert.Equal([("ticketOrder.correctContact", order.Code)], await AuditAsync(staff));
        Assert.Null(await app.DbAsync(db => db.AuditEntries.Where(entry => entry.ActorId == staff.UserId).Select(entry => entry.Summary).SingleAsync()));
        // Counted among the data rights that were exercised (AC-7), without saying whose it was.
        Assert.Equal(requests + 1, await RectificationsAsync());
        // The old values are gone everywhere, and the new ones are with the order only.
        Assert.Empty(await app.FindTextAsync("Wrongname"));
        Assert.Empty(await app.FindTextAsync("1157640901"));
        Assert.All(
            [.. await app.FindTextAsync("Rightname"), .. await app.FindTextAsync("1157640902")],
            place => Assert.StartsWith("TicketOrders", place));
    }

    [Fact]
    public async Task A_correction_needs_a_name_a_phone_and_the_version_on_screen()
    {
        var staff = await app.StaffAsync(StaffRoles.Staff);
        var guest = await app.GuestAsync();
        var order = await app.BuyAsync(guest, await app.MatchAsync(), 1);
        var version = (await staff.GetAsync($"ticket-orders/{order.Id}")).Read<OrderView>().Version;

        Assert.Equal(["name", "phone", "version"], (await staff.PatchAsync($"ticket-orders/{order.Id}/contact", new { }))
            .ExpectProblem(400, "validation_failed").Errors!.Select(error => error.Field).Order());
        (await CorrectAsync(staff, order.Id, " ", "+201115550102", version)).ExpectInvalid("name", "required");
        (await CorrectAsync(staff, order.Id, new string('x', 81), "+201115550102", version)).ExpectInvalid("name", "too_long");
        (await CorrectAsync(staff, order.Id, "Somebody", "12345", version)).ExpectInvalid("phone", "invalid_phone");
        (await CorrectAsync(staff, order.Id, "Somebody", "+201115550102", version - 1)).ExpectProblem(409, "version_conflict");
        (await CorrectAsync(staff, Guid.NewGuid(), "Somebody", "+201115550102", 1)).ExpectProblem(404, "not_found");
        (await CorrectAsync(guest, order.Id, "Somebody", "+201115550102", version, "/api/panel/v1/")).ExpectProblem(401, "unauthenticated");

        Assert.Equal(order.Contact, (await app.FindAsync(guest, order.Id)).Contact);
        Assert.Empty(await AuditAsync(staff));
    }

    /// <summary>Otherwise a guessed number could be confirmed by a correction that leaves no trace.</summary>
    [Fact]
    public async Task A_correction_that_changes_nothing_looks_and_counts_like_any_other()
    {
        var staff = await app.StaffAsync(StaffRoles.Staff);
        var order = await app.BuyAsync(await app.GuestAsync(), await app.MatchAsync(), 1);
        var version = (await staff.GetAsync($"ticket-orders/{order.Id}")).Read<OrderView>().Version;

        var same = (await CorrectAsync(staff, order.Id, order.Contact.Name, order.Contact.Phone, version)).Read<OrderView>();

        Assert.Equal(version + 1, same.Version);
        Assert.Equal([("ticketOrder.correctContact", order.Code)], await AuditAsync(staff));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task An_erased_order_never_gets_a_person_again(bool byRetention)
    {
        var staff = await app.StaffAsync(StaffRoles.Staff);
        var guest = await app.GuestAsync();
        var order = await app.BuyAsync(guest, await app.MatchAsync(), 1);
        if (byRetention)
        {
            await app.UseAsync(services => services.GetServices<IAccountDataSource>().Single(source => source.Section == "ticketOrders")
                .EraseStaleAsync(new StaleCutoffs(app.Now.AddYears(1), app.Now.AddYears(1)), CancellationToken.None));
        }
        else
        {
            Assert.False((await app.UseAsync(services => services.GetRequiredService<AccountLifecycle>()
                .EraseAsync(guest.UserId, DataRequestChannels.Customer, CancellationToken.None))).Failed);
        }

        var version = (await staff.GetAsync($"ticket-orders/{order.Id}")).Read<OrderView>().Version;
        (await CorrectAsync(staff, order.Id, "Somebody", "+201115550102", version)).ExpectProblem(409, "contact_erased");
        (await CorrectAsync(staff, order.Id, "Somebody", "+201115550102", version - 1)).ExpectProblem(409, "contact_erased");

        Assert.Equal((null, null), await app.DbAsync(async db =>
        {
            var row = await db.TicketOrders.AsNoTracking().SingleAsync(entity => entity.Id == order.Id);
            return (row.ContactName, row.ContactPhone);
        }));
        Assert.Empty(await AuditAsync(staff));
    }

    [Fact]
    public async Task Customers_have_no_way_in()
    {
        var order = await app.BuyAsync(await app.GuestAsync(), await app.MatchAsync(), 1);
        var guest = await app.GuestAsync();

        (await guest.GetAsync($"/api/panel/v1/ticket-orders/{order.Id}")).ExpectProblem(401, "unauthenticated");
        (await guest.PostAsync("/api/panel/v1/ticket-orders/search", new { q = "Mona" })).ExpectProblem(401, "unauthenticated");
    }

    private static async Task<Paged<PanelTicketOrder>> SearchAsync(TestClient staff, object search) =>
        (await staff.PostAsync("ticket-orders/search", search)).Read<Paged<PanelTicketOrder>>();

    private Task<int> RectificationsAsync() => app.DbAsync(db => db.DataRequests.CountAsync(request =>
        request.Kind == DataRequestKinds.Rectification && request.Channel == DataRequestChannels.Staff));

    private static Task<ApiResponse> CorrectAsync(
        TestClient client, Guid order, string name, string phone, int version, string surface = "") =>
        client.PatchAsync($"{surface}ticket-orders/{order}/contact", new { name, phone, version });

    private static Task<ApiResponse> CancelAsync(TestClient staff, Guid order, object body) =>
        staff.PostAsync($"ticket-orders/{order}/cancel", body);

    private Task<List<(string, string?)>> AuditAsync(TestClient staff) => app.DbAsync(async db =>
        (await db.AuditEntries.Where(entry => entry.ActorId == staff.UserId).OrderBy(entry => entry.At)
            .Select(entry => new { entry.Action, entry.SubjectCode }).ToListAsync())
        .Select(entry => (entry.Action, entry.SubjectCode)).ToList());

    private sealed record OrderView(
        Guid Id, string Status, int Version, long RefundableMinor, long? RefundedMinor, IReadOnlyList<SeatLine> SeatLines,
        Payments.PaymentInfo Payment, IReadOnlyList<OrderHistoryEntry> History, PanelCustomerRef? Customer, int UsedTickets);
}
