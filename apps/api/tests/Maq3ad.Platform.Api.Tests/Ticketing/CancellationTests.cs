using Maq3ad.Platform.Api.Matches;
using Maq3ad.Platform.Api.Payments;
using Maq3ad.Platform.Api.Tests.Harness;
using Maq3ad.Platform.Api.Ticketing;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Tests.Ticketing;

/// <summary>Cancelling, refunds, and what customers may do when staff change a match.</summary>
public sealed class CancellationTests(TicketingApp app) : IClassFixture<TicketingApp>
{
    /// <summary>AT-1: the policy is on the hold already, before anything is paid.</summary>
    [Fact]
    public async Task AT1_the_deadline_is_known_before_paying()
    {
        var soon = await app.MatchAsync(kickoffIn: TimeSpan.FromHours(47));
        var guest = await app.GuestAsync();

        var hold = (await app.HoldAsync(guest, soon, 1)).Read<TicketHold>();

        Assert.False(hold.CancellableAfterPayment);
        Assert.Equal(await app.MatchRowAsync(soon, row => row.KickoffAt.AddHours(-48)), hold.CancelDeadlineAt);
        var order = (await app.PlaceAsync(guest, soon)).Read<TicketOrderInfo>(201);
        Assert.True(order.CanCancel);
        (await app.PayAsync(guest, order)).Expect(200);
        Assert.False((await app.FindAsync(guest, order.Id)).CanCancel);
        (await app.CancelAsync(guest, order.Id)).ExpectProblem(409, "cancel_window_closed");
    }

    [Fact]
    public async Task Inside_the_window_everything_comes_back_fee_included()
    {
        var match = await app.MatchAsync();
        var guest = await app.GuestAsync();
        var order = await app.BuyAsync(guest, match, 1, 2);
        var requestId = TestClient.NewRequestId();

        var cancelled = (await app.CancelAsync(guest, order.Id, requestId, "Cannot come")).Read<TicketOrderInfo>();
        var again = (await app.CancelAsync(guest, order.Id, requestId, "Cannot come")).Read<TicketOrderInfo>();

        Assert.Equal(("cancelled", "refunded", 84_000L, false),
            (cancelled.Status, cancelled.Payment!.Status, cancelled.RefundedMinor!.Value, cancelled.CanCancel));
        Assert.All(cancelled.Tickets, ticket => Assert.Equal("cancelled", ticket.Status));
        Assert.Equal((cancelled.CancelledAt, cancelled.Version), (again.CancelledAt, again.Version));
        Assert.Empty(await app.LiveClaimsAsync(match));
        (await app.CancelAsync(guest, order.Id, requestId, "Another reason")).ExpectProblem(409, "request_mismatch");
        (await app.CancelAsync(guest, order.Id)).ExpectProblem(409, "order_not_cancellable");
        (await app.HoldAsync(await app.GuestAsync(), match, 1, 2)).Expect(200);
    }

    [Fact]
    public async Task The_window_closes_48_hours_before_kick_off()
    {
        var match = await app.MatchAsync(kickoffIn: TimeSpan.FromHours(49));
        var guest = await app.GuestAsync();
        var order = await app.BuyAsync(guest, match, 1);
        Assert.True((await app.FindAsync(guest, order.Id)).CanCancel);
        app.Clock.Advance(TimeSpan.FromHours(1.1));

        var late = await app.FindAsync(guest, order.Id);

        Assert.Equal((false, 0L), (late.CanCancel, late.RefundableMinor));
        (await app.CancelAsync(guest, order.Id)).ExpectProblem(409, "cancel_window_closed");
    }

    [Fact]
    public async Task An_unpaid_order_is_cancelled_without_a_refund()
    {
        var match = await app.MatchAsync(kickoffIn: TimeSpan.FromHours(5));
        var guest = await app.GuestAsync();
        var order = await app.OrderAsync(guest, match, 1);

        var cancelled = (await app.CancelAsync(guest, order.Id)).Read<TicketOrderInfo>();

        Assert.Equal(("cancelled", "cancelled", null), (cancelled.Status, cancelled.Payment!.Status, cancelled.RefundedMinor));
        (await app.PayAsync(guest, order)).ExpectProblem(409, "payment_not_pending");
        Assert.Empty(await app.LiveClaimsAsync(match));
    }

    /// <summary>AT-2: a new date opens the cancellation again, although its deadline has passed.</summary>
    [Fact]
    public async Task AT2_a_new_date_lets_customers_cancel_for_a_full_refund()
    {
        var match = await app.MatchAsync(kickoffIn: TimeSpan.FromHours(30));
        var admin = await app.StaffAsync();
        var (leaves, stays) = (await app.GuestAsync(), await app.GuestAsync());
        var (first, second) = (await app.BuyAsync(leaves, match, 1), await app.BuyAsync(stays, match, 2));
        var before = await app.MatchRowAsync(match, row => row.KickoffAt);
        Assert.False(first.CanCancel);

        (await RescheduleAsync(admin, match, before.AddHours(3), 1, "Floodlights are being repaired")).Expect(200);

        var told = await app.FindAsync(leaves, first.Id);
        Assert.Equal(("matchRescheduled", "Floodlights are being repaired", before, true),
            (told.ChangeNotice!.Kind, told.ChangeNotice.Reason, told.ChangeNotice.PreviousStartsAt!.Value, told.ChangeNotice.NeedsAnswer));
        Assert.Equal((true, 42_000L, before.AddHours(3)), (told.CanCancel, told.RefundableMinor, told.Match.KickoffAt));
        Assert.Equal(42_000L, (await app.CancelAsync(leaves, first.Id)).Read<TicketOrderInfo>().RefundedMinor);

        // Whoever accepts is back under the usual rules, and can only accept once.
        var seen = await app.FindAsync(stays, second.Id);
        (await AcceptAsync(stays, second.Id, seen.Version - 1)).ExpectProblem(409, "version_conflict");
        var requestId = TestClient.NewRequestId();
        var accepted = (await AcceptAsync(stays, second.Id, seen.Version, requestId)).Read<TicketOrderInfo>();
        Assert.Equal((false, false), (accepted.ChangeNotice!.NeedsAnswer, accepted.CanCancel));
        (await AcceptAsync(stays, second.Id, seen.Version, requestId)).Expect(200);
        (await AcceptAsync(stays, second.Id)).ExpectProblem(409, "no_pending_change");
        (await app.CancelAsync(stays, second.Id)).ExpectProblem(409, "cancel_window_closed");
    }

    [Fact]
    public async Task Moving_twice_keeps_the_agreed_date_and_moving_back_ends_the_matter()
    {
        var match = await app.MatchAsync();
        var admin = await app.StaffAsync();
        var guest = await app.GuestAsync();
        var order = await app.BuyAsync(guest, match, 1);
        var agreed = await app.MatchRowAsync(match, row => row.KickoffAt);

        (await RescheduleAsync(admin, match, agreed.AddDays(40), 1, "First")).Expect(200);
        (await RescheduleAsync(admin, match, agreed.AddDays(41), 2, "Second")).Expect(200);
        var notice = (await app.FindAsync(guest, order.Id)).ChangeNotice!;
        Assert.Equal((agreed, "Second"), (notice.PreviousStartsAt!.Value, notice.Reason));

        (await RescheduleAsync(admin, match, agreed, 3, "As planned after all")).Expect(200);
        Assert.Null((await app.FindAsync(guest, order.Id)).ChangeNotice);
        (await AcceptAsync(guest, order.Id)).ExpectProblem(409, "no_pending_change");
    }

    /// <summary>AT-2: calling the match off pays everybody back without them asking.</summary>
    [Fact]
    public async Task AT2_a_cancelled_match_refunds_every_order()
    {
        var match = await app.MatchAsync(kickoffIn: TimeSpan.FromHours(20));
        var admin = await app.StaffAsync();
        var (paid, unpaid, holding) = (await app.GuestAsync(), await app.GuestAsync(), await app.GuestAsync());
        var paidOrder = await app.BuyAsync(paid, match, 1, 2);
        var unpaidOrder = await app.OrderAsync(unpaid, match, 3);
        (await app.HoldAsync(holding, match, 4)).Expect(200);
        var body = new { reason = "Sandstorm", version = 1, requestId = TestClient.NewRequestId() };

        var cancelled = (await admin.PostAsync($"matches/{match}/cancel", body)).Read<PanelMatchView>();
        (await admin.PostAsync($"matches/{match}/cancel", body)).Expect(200);

        Assert.Equal(("cancelled", 0, 0, 0L), (cancelled.SalesStatus, cancelled.Sold, cancelled.Held, cancelled.RevenueMinor));
        var (first, second) = (await app.FindAsync(paid, paidOrder.Id), await app.FindAsync(unpaid, unpaidOrder.Id));
        Assert.Equal(("cancelled", 84_000L, "refunded"), (first.Status, first.RefundedMinor!.Value, first.Payment!.Status));
        Assert.Equal(("cancelled", null, "cancelled"), (second.Status, second.RefundedMinor, second.Payment!.Status));
        Assert.Equal(("matchCancelled", "Sandstorm", false),
            (first.ChangeNotice!.Kind, first.ChangeNotice.Reason, first.ChangeNotice.NeedsAnswer));
        Assert.Empty(await app.LiveClaimsAsync(match));
        (await holding.GetAsync($"matches/{match}/hold")).Expect(204);
        (await app.PlaceAsync(holding, match)).ExpectProblem(409, "hold_not_found");
        (await app.HoldAsync(holding, match, 4)).ExpectProblem(409, "sales_closed");
        (await RescheduleAsync(admin, match, app.Now.AddDays(80), 2, "Try again")).ExpectProblem(409, "match_not_editable");
        Assert.Equal(1, await app.DbAsync(db => db.AuditEntries.CountAsync(
            entry => entry.Action == "match.cancel" && entry.SubjectId == match.ToString())));
    }

    internal static Task<ApiResponse> RescheduleAsync(TestClient admin, Guid match, DateTimeOffset kickoffAt, int version, string reason) =>
        admin.PatchAsync($"matches/{match}", new { kickoffAt, version, reason });

    internal static Task<ApiResponse> AcceptAsync(TestClient customer, Guid order, int? version = null, string? requestId = null) =>
        customer.PostAsync($"ticket-orders/{order}/accept-change", new { requestId = requestId ?? TestClient.NewRequestId(), version });
}

/// <summary>What the tests read of the panel's match.</summary>
public sealed record PanelMatchView(
    Guid Id, string Slug, string SalesStatus, DateTimeOffset KickoffAt, DateTimeOffset SalesOpenAt, DateTimeOffset SalesCloseAt,
    bool SalesPaused, int Sold, int Held, long RevenueMinor, int? SeatsLeft, long? FromTotalMinor, int Version,
    IReadOnlyList<MatchCategory> Categories);
