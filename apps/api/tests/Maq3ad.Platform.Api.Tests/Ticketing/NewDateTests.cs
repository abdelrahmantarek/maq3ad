using System.Text.Json;
using Maq3ad.Platform.Api.Schedule;
using Maq3ad.Platform.Api.Tests.Harness;
using Maq3ad.Platform.Api.Ticketing;
using static Maq3ad.Platform.Api.Tests.Ticketing.CancellationTests;

namespace Maq3ad.Platform.Api.Tests.Ticketing;

/// <summary>
/// How long a new date of a match waits for the customer's answer. Matches of other tests would
/// occupy the stadium at the new date, so these have a database of their own.
/// </summary>
public sealed class NewDateTests(TicketingApp app) : IClassFixture<TicketingApp>
{
    /// <summary>Whoever says nothing keeps the order: nobody watches the match and takes the money back.</summary>
    [Fact]
    public async Task An_unanswered_new_date_counts_as_accepted_once_the_match_starts()
    {
        var match = await app.MatchAsync(kickoffIn: TimeSpan.FromHours(3));
        var guest = await app.GuestAsync();
        var order = await app.BuyAsync(guest, match, 1);
        var before = await app.MatchRowAsync(match, row => row.KickoffAt);
        (await RescheduleAsync(await app.StaffAsync(), match, before.AddHours(1), 1, "Late team bus")).Expect(200);

        app.Clock.Advance(before.AddHours(1).AddMinutes(-1) - app.Now);
        var open = await app.FindAsync(guest, order.Id);
        Assert.Equal((true, true, 42_000L), (open.ChangeNotice!.NeedsAnswer, open.CanCancel, open.RefundableMinor));
        Assert.Equal("matchRescheduled", await NewsAsync(guest, order.Id));
        Assert.True(await ExportedAsync(guest));

        app.Clock.Advance(TimeSpan.FromMinutes(1));
        var closed = await app.FindAsync(guest, order.Id);
        Assert.Equal(("confirmed", false, false, 0L), (closed.Status, closed.ChangeNotice!.NeedsAnswer, closed.CanCancel, closed.RefundableMinor));
        Assert.Equal((before, "Late team bus"), (closed.ChangeNotice.PreviousStartsAt!.Value, closed.ChangeNotice.Reason));
        Assert.Null(await NewsAsync(guest, order.Id));
        Assert.False(await ExportedAsync(guest));
        (await AcceptAsync(guest, order.Id)).ExpectProblem(409, "no_pending_change");
        (await app.CancelAsync(guest, order.Id)).ExpectProblem(409, "cancel_window_closed");

        app.Clock.Advance(TimeSpan.FromHours(3));
        (await app.CancelAsync(guest, order.Id)).ExpectProblem(409, "cancel_window_closed");
        Assert.Null((await app.FindAsync(guest, order.Id)).RefundedMinor);
    }

    [Fact]
    public async Task A_new_date_is_news_until_it_is_answered_and_a_cancellation_stays_news()
    {
        var match = await app.MatchAsync();
        var admin = await app.StaffAsync();
        var (stays, leaves, removed) = (await app.GuestAsync(), await app.GuestAsync(), await app.GuestAsync());
        var (kept, dropped, ended) = (await app.BuyAsync(stays, match, 1), await app.BuyAsync(leaves, match, 2), await app.BuyAsync(removed, match, 3));
        Assert.Null(await NewsAsync(stays, kept.Id));

        var kickoffAt = await app.MatchRowAsync(match, row => row.KickoffAt);
        (await RescheduleAsync(admin, match, kickoffAt.AddDays(40), 1, "Pitch works")).Expect(200);
        Assert.Equal("matchRescheduled", await NewsAsync(stays, kept.Id));
        Assert.Equal("matchRescheduled", await NewsAsync(leaves, dropped.Id));

        (await AcceptAsync(stays, kept.Id)).Expect(200);
        (await app.CancelAsync(leaves, dropped.Id)).Expect(200);
        var version = (await app.FindAsync(removed, ended.Id)).Version;
        (await admin.PostAsync($"ticket-orders/{ended.Id}/cancel", new { version, reason = "Asked by phone", requestId = TestClient.NewRequestId() })).Expect(200);
        Assert.Null(await NewsAsync(stays, kept.Id));
        Assert.Null(await NewsAsync(leaves, dropped.Id));
        Assert.Equal("cancelledByStaff", await NewsAsync(removed, ended.Id));

        (await admin.PostAsync($"matches/{match}/cancel", new { version = 2, reason = "Storm", requestId = TestClient.NewRequestId() })).Expect(200);
        Assert.Equal("matchCancelled", await NewsAsync(stays, kept.Id));
        Assert.Null(await NewsAsync(leaves, dropped.Id));
    }

    /// <summary>What "my schedule" tells the customer about an order.</summary>
    private static async Task<string?> NewsAsync(TestClient customer, Guid order) =>
        (await customer.GetAsync("me/schedule?scope=all")).Read<SchedulePage>().Items.Single(item => item.Id == order).Notice;

    /// <summary>Whether the customer's only order still waits for an answer, according to their data export.</summary>
    private static async Task<bool> ExportedAsync(TestClient customer) =>
        (await customer.GetAsync("me/export")).Read<JsonElement>().GetProperty("ticketOrders").GetProperty("orders")[0]
            .GetProperty("changeNotice").GetProperty("needsAnswer").GetBoolean();
}
