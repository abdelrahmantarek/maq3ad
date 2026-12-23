using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Tests.Harness;
using Maq3ad.Platform.Api.Ticketing;
using Microsoft.EntityFrameworkCore;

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
            order.Code, order.Code.ToLowerInvariant().Replace("-", ""), order.Tickets[0].Code, "هالة", "100%", "01112223334", "٠١١١٢٢٢", "222 3334",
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
    public async Task Customers_have_no_way_in()
    {
        var order = await app.BuyAsync(await app.GuestAsync(), await app.MatchAsync(), 1);
        var guest = await app.GuestAsync();

        (await guest.GetAsync($"/api/panel/v1/ticket-orders/{order.Id}")).ExpectProblem(401, "unauthenticated");
        (await guest.PostAsync("/api/panel/v1/ticket-orders/search", new { q = "Mona" })).ExpectProblem(401, "unauthenticated");
    }

    private static async Task<Paged<PanelTicketOrder>> SearchAsync(TestClient staff, object search) =>
        (await staff.PostAsync("ticket-orders/search", search)).Read<Paged<PanelTicketOrder>>();

    private static Task<ApiResponse> CancelAsync(TestClient staff, Guid order, object body) =>
        staff.PostAsync($"ticket-orders/{order}/cancel", body);

    private Task<List<(string, string?)>> AuditAsync(TestClient staff) => app.DbAsync(async db =>
        (await db.AuditEntries.Where(entry => entry.ActorId == staff.UserId).OrderBy(entry => entry.At)
            .Select(entry => new { entry.Action, entry.SubjectCode }).ToListAsync())
        .Select(entry => (entry.Action, entry.SubjectCode)).ToList());

    private sealed record OrderView(
        Guid Id, string Status, int Version, long RefundableMinor, long? RefundedMinor, IReadOnlyList<SeatLine> SeatLines,
        Payments.PaymentInfo Payment, IReadOnlyList<OrderHistoryEntry> History);
}
