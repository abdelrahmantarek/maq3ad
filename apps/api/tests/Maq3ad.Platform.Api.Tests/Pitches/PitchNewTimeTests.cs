using System.Text.Json;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Pitches;
using Maq3ad.Platform.Api.Schedule;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Pitches;

/// <summary>How long a new time chosen by staff waits for the customer's answer.</summary>
public sealed class PitchNewTimeTests(TestApp app) : PitchTest(app), IClassFixture<TestApp>
{
    private static readonly DateTimeOffset Ten = Local("2027-01-20 10:00");
    private static readonly DateTimeOffset Eleven = Ten.AddHours(1);

    /// <summary>A paid booking at ten that staff have moved to eleven, on a pitch of its own.</summary>
    private async Task<PitchBookingView> MovedAsync(TestClient customer)
    {
        var booking = await ConfirmAsync(customer, await PitchAsync(), Ten);
        (await (await App.StaffAsync()).PostAsync($"pitch-bookings/{booking.Id}/move", MoveBody(Eleven, booking.Version))).Expect(200);
        return await ReadAsync(customer, booking.Id);
    }

    private static Task<ApiResponse> AcceptAsync(TestClient customer, Guid booking) =>
        customer.PostAsync($"pitch-bookings/{booking}/accept-change", new { requestId = Id() });

    private static Task<ApiResponse> RescheduleAsync(TestClient customer, PitchBookingView booking, DateTimeOffset startsAt) =>
        customer.PostAsync($"pitch-bookings/{booking.Id}/reschedule", new { startsAt, version = booking.Version, requestId = Id() });

    private async Task<ApiResponse> CancelByStaffAsync(PitchBookingView booking) =>
        await (await App.StaffAsync()).PostAsync($"pitch-bookings/{booking.Id}/cancel", new { reason = "Storm", version = booking.Version, requestId = Id() });

    /// <summary>What "my schedule" tells the customer about a booking.</summary>
    private static async Task<string?> NewsAsync(TestClient customer, Guid booking) =>
        (await customer.GetAsync("me/schedule?scope=all")).Read<SchedulePage>().Items.Single(item => item.Id == booking).Notice;

    /// <summary>Whether the customer's only booking still waits for an answer, according to their data export.</summary>
    private static async Task<bool> ExportedAsync(TestClient customer) =>
        (await customer.GetAsync("me/export")).Read<JsonElement>().GetProperty("pitchBookings")[0].At("changeNotice.needsAnswer").GetBoolean();

    /// <summary>What deleting the account now would give back for each booking that has not started.</summary>
    private Task<List<long>> RefundsOnErasureAsync(TestClient customer) => App.UseAsync(async services =>
        (await services.GetRequiredService<AccountLifecycle>().PreviewErasureAsync(customer.UserId, CancellationToken.None))
            .Items.Select(item => item.RefundMinor).ToList());

    [Fact]
    public async Task Both_answers_are_taken_until_the_last_minute_before_the_new_time()
    {
        var (leaves, stays) = (await App.GuestAsync(), await App.GuestAsync());
        var (dropped, kept) = (await MovedAsync(leaves), await MovedAsync(stays));

        App.Clock.SetUtcNow(Eleven.AddMinutes(-1));
        var open = await ReadAsync(leaves, dropped.Id);
        Assert.True(open is { CanCancel: true, CanReschedule: true, RefundableMinor: OffPeakTotal, ChangeNotice.NeedsAnswer: true });
        Assert.True(open.CancelDeadlineAt < App.Now);
        Assert.Equal("moved", await NewsAsync(leaves, dropped.Id));
        Assert.True(await ExportedAsync(leaves));
        Assert.Equal([OffPeakTotal], await RefundsOnErasureAsync(leaves));

        Assert.Equal(OffPeakTotal, (await CancelAsync(leaves, dropped.Id)).Read<PitchBookingView>().RefundedMinor);
        var accepted = (await AcceptAsync(stays, kept.Id)).Read<PitchBookingView>();
        Assert.True(accepted is { Status: "confirmed", CanCancel: false, RefundableMinor: 0, ChangeNotice.NeedsAnswer: false });
        Assert.Null(await NewsAsync(leaves, dropped.Id));
        Assert.Null(await NewsAsync(stays, kept.Id));
    }

    /// <summary>Whoever says nothing keeps the booking: nobody plays the hour and takes the money back.</summary>
    [Fact]
    public async Task An_unanswered_new_time_counts_as_accepted_once_the_booking_starts()
    {
        var guest = await App.GuestAsync();
        var booking = await MovedAsync(guest);

        foreach (var now in new[] { Eleven, Eleven.AddMinutes(59) })
        {
            App.Clock.SetUtcNow(now);
            var closed = await ReadAsync(guest, booking.Id);
            Assert.True(closed is { Status: "confirmed", CanCancel: false, CanReschedule: false, RefundableMinor: 0, ChangeNotice.NeedsAnswer: false });
            Assert.Equal((Ten, "Floodlights are out"), (closed.ChangeNotice!.PreviousStartsAt!.Value, closed.ChangeNotice.Reason));
            Assert.Null(await NewsAsync(guest, booking.Id));
            Assert.False(await ExportedAsync(guest));
            Assert.Empty(await RefundsOnErasureAsync(guest));
            (await AcceptAsync(guest, booking.Id)).ExpectProblem(409, "no_pending_change");
            (await CancelAsync(guest, booking.Id)).ExpectProblem(409, "cancel_window_closed");
            (await RescheduleAsync(guest, closed, Eleven.AddHours(3))).ExpectProblem(409, "cancel_window_closed");
        }

        App.Clock.SetUtcNow(Eleven.AddHours(1));
        (await AcceptAsync(guest, booking.Id)).ExpectProblem(409, "no_pending_change");
        (await CancelAsync(guest, booking.Id)).ExpectProblem(409, "booking_not_cancellable");
        Assert.True(await ReadAsync(guest, booking.Id) is { Status: "completed", RefundedMinor: null, ChangeNotice.NeedsAnswer: false });
    }

    [Fact]
    public async Task Staff_may_still_cancel_a_moved_booking_until_it_ends()
    {
        var guest = await App.GuestAsync();
        var (stopped, over) = (await MovedAsync(guest), await MovedAsync(guest));

        App.Clock.SetUtcNow(Eleven.AddMinutes(59));
        Assert.Equal(OffPeakTotal, (await CancelByStaffAsync(stopped)).Number("refundedMinor"));
        Assert.Equal("cancelledByStaff", await NewsAsync(guest, stopped.Id));

        App.Clock.SetUtcNow(Eleven.AddHours(1));
        (await CancelByStaffAsync(over)).ExpectProblem(409, "booking_not_cancellable");
    }
}
