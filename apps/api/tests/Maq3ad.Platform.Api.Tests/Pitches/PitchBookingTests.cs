using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Payments;
using Maq3ad.Platform.Api.Pitches;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Tests.Pitches;

public sealed class PitchBookingTests(TestApp app) : PitchTest(app), IClassFixture<TestApp>
{
    private static readonly DateTimeOffset Tomorrow16 = Local("2027-01-20 16:00");

    [Fact]
    public async Task A_booking_goes_from_hold_to_confirmation()
    {
        var pitch = await PitchAsync();
        var guest = await App.GuestAsync();

        var held = await HoldAsync(guest, pitch, Tomorrow16, 2);
        Assert.Equal("held", held.Status);
        Assert.Matches("^ML-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$", held.Code);
        // One slot at the day price and one in the evening.
        Assert.Equal([OffPeakTotal, PeakTotal], held.Lines.Select(line => line.TotalMinor));
        Assert.Equal(new Pricing(75_000, 3_750, 78_750, "SAR"), held.Pricing);
        Assert.Equal(TimeSpan.FromMinutes(10), held.HoldExpiresAt!.Value - held.CreatedAt);
        Assert.Null(held.Contact);
        Assert.Null(held.Payment);
        Assert.Null(held.PaymentDueAt);

        var pending = await CheckoutAsync(guest, held.Id, note: "Two teams of four");
        Assert.Equal("pendingPayment", pending.Status);
        Assert.Equal(new Contact("Test Player", "+447700900111"), pending.Contact);
        Assert.Equal((8, "Two teams of four", "2026-12-24.2"), (pending.Players, pending.Note, pending.TermsVersion));
        Assert.Null(pending.HoldExpiresAt);
        Assert.InRange(pending.PaymentDueAt!.Value - pending.ServerTime, TimeSpan.FromMinutes(4.9), TimeSpan.FromMinutes(5));
        Assert.Equal(("demo", "pending", 78_750L), (pending.Payment!.Provider, pending.Payment.Status, pending.Payment.AmountMinor));

        var declined = await PayAsync(guest, pending, "decline");
        declined.Expect(200);
        Assert.Equal("pendingPayment", declined.Text("subject.status"));

        var paid = await PayAsync(guest, pending);
        paid.Expect(200);
        Assert.Equal("confirmed", paid.Text("subject.status"));

        var confirmed = await ReadAsync(guest, held.Id);
        Assert.Equal("confirmed", confirmed.Status);
        Assert.Equal(("succeeded", 2), (confirmed.Payment!.Status, confirmed.Payment.Attempts));
        Assert.True(confirmed is { CanCancel: true, CanReschedule: true, RefundableMinor: 78_750, RefundedMinor: null, PaymentDueAt: null });
        Assert.NotNull(confirmed.ConfirmedAt);
        Assert.Equal("mine", await SlotStatusAsync(guest, pitch, Tomorrow16));

        var history = await App.DbAsync(db => db.PitchBookingHistory.Where(row => row.BookingId == held.Id).OrderBy(row => row.Id)
            .Select(row => $"{row.From}>{row.To}:{row.Actor}").ToListAsync());
        Assert.Equal([">held:customer", "held>pendingPayment:customer", "pendingPayment>confirmed:customer"], history);
        var consents = await App.DbAsync(db => db.ConsentRecords.Where(row => row.SubjectId == held.Id).Select(row => $"{row.Kind}/{row.Source}").ToListAsync());
        Assert.Equal(["adult/pitch", "terms/pitch"], consents.Order());
    }

    [Fact]
    public async Task The_reference_is_a_picture_for_the_owner_once_the_booking_is_made()
    {
        var guest = await App.GuestAsync();
        var held = await HoldAsync(guest, await PitchAsync(), Tomorrow16);
        var picture = $"pitch-bookings/{held.Id}/qr.svg";
        (await guest.GetAsync(picture)).ExpectProblem(404, "not_found");

        (await PayAsync(guest, await CheckoutAsync(guest, held.Id))).Expect(200);

        var answer = await guest.GetAsync(picture);
        answer.Expect(200);
        Assert.Equal("image/svg+xml", answer.Message.Content.Headers.ContentType!.MediaType);
        Assert.True(answer.Message.Headers.CacheControl!.NoStore);
        Assert.Equal(QrPicture.Svg(held.Code), answer.Body);
        (await (await App.GuestAsync()).GetAsync(picture)).ExpectProblem(404, "not_found");
        (await App.Visitor().GetAsync(picture)).ExpectProblem(401, "unauthenticated");
    }

    [Fact]
    public async Task AP2_the_cancellation_deadline_is_known_from_the_hold_on()
    {
        var pitch = await PitchAsync();
        var guest = await App.GuestAsync();

        var later = await HoldAsync(guest, pitch, Tomorrow16);
        Assert.Equal(Tomorrow16.AddHours(-6), later.CancelDeadlineAt);
        Assert.True(later.CancellableAfterPayment);

        var soon = await HoldAsync(guest, pitch, Local("2027-01-19 14:00"));
        Assert.Equal(Local("2027-01-19 08:00"), soon.CancelDeadlineAt);
        Assert.False(soon.CancellableAfterPayment);
        Assert.True(soon.CanCancel);
    }

    [Theory]
    [InlineData("2027-01-20 07:00", 1, 422, "outside_opening_hours")]
    [InlineData("2027-01-20 23:00", 2, 422, "outside_opening_hours")]
    [InlineData("2027-01-20 16:30", 1, 422, "invalid_slot_start")]
    [InlineData("2027-01-19 12:00", 1, 422, "slot_in_past")]
    [InlineData("2027-01-18 16:00", 1, 422, "slot_in_past")]
    [InlineData("2027-02-03 08:00", 1, 422, "too_far_ahead")]
    [InlineData("2027-01-20 10:00", 5, 422, "too_many_slots")]
    public async Task Time_that_cannot_be_booked_is_refused(string start, int slots, int status, string code)
    {
        var pitch = await PitchAsync();
        var guest = await App.GuestAsync();

        var response = await guest.PostAsync("pitch-bookings", HoldBody(pitch, Local(start), slots));

        response.ExpectProblem(status, code);
        if (code == "too_many_slots")
        {
            Assert.Equal(4, response.Number("params.max"));
        }
    }

    [Fact]
    public async Task The_first_and_the_last_slot_that_can_be_booked()
    {
        var pitch = await PitchAsync();
        var guest = await App.GuestAsync();

        await HoldAsync(guest, pitch, Local("2027-01-19 13:00"));
        await HoldAsync(guest, pitch, Local("2027-02-02 20:00"), 4);
    }

    [Fact]
    public async Task Neighbouring_bookings_touch_and_overlapping_ones_are_refused()
    {
        var pitch = await PitchAsync();
        await HoldAsync(await App.GuestAsync(), pitch, Local("2027-01-20 12:00"), 2);

        await HoldAsync(await App.GuestAsync(), pitch, Local("2027-01-20 11:00"));
        await HoldAsync(await App.GuestAsync(), pitch, Local("2027-01-20 14:00"));
        foreach (var (start, slots) in new[] { ("12:00", 1), ("13:00", 1), ("10:00", 4), ("13:00", 2) })
        {
            var response = await (await App.GuestAsync()).PostAsync("pitch-bookings", HoldBody(pitch, Local($"2027-01-20 {start}"), slots));
            response.ExpectProblem(409, "slot_unavailable");
            Assert.False(response.Json.TryGetProperty("params", out _), "Says nothing about who has it.");
        }

        await AssertNoOverlapAsync(pitch);
    }

    [Fact]
    public async Task Another_hold_on_the_same_pitch_replaces_the_first()
    {
        var pitch = await PitchAsync();
        var guest = await App.GuestAsync();
        var first = await HoldAsync(guest, pitch, Tomorrow16, 2);

        // The new choice may overlap the old one: it is the same person changing their mind.
        var second = await HoldAsync(guest, pitch, Tomorrow16.AddHours(1), 2);

        Assert.Equal("cancelled", (await ReadAsync(guest, first.Id)).Status);
        Assert.Equal("held", second.Status);
        Assert.Equal("free", await SlotStatusAsync(guest, pitch, Tomorrow16));
    }

    [Fact]
    public async Task A_refused_hold_leaves_the_earlier_one_alone()
    {
        var pitch = await PitchAsync();
        var guest = await App.GuestAsync();
        await HoldAsync(await App.GuestAsync(), pitch, Tomorrow16);
        var mine = await HoldAsync(guest, pitch, Tomorrow16.AddHours(2));

        (await guest.PostAsync("pitch-bookings", HoldBody(pitch, Tomorrow16))).ExpectProblem(409, "slot_unavailable");

        Assert.Equal("held", (await ReadAsync(guest, mine.Id)).Status);
        Assert.Equal("mine", await SlotStatusAsync(guest, pitch, Tomorrow16.AddHours(2)));
    }

    [Fact]
    public async Task Two_unpaid_bookings_at_a_time_are_enough()
    {
        var guest = await App.GuestAsync();
        var first = await HoldAsync(guest, await PitchAsync(), Tomorrow16);
        await HoldAsync(guest, await PitchAsync(), Tomorrow16);
        var third = await PitchAsync();

        var refused = await guest.PostAsync("pitch-bookings", HoldBody(third, Tomorrow16));
        refused.ExpectProblem(422, "too_many_holds");
        Assert.Equal(2, refused.Number("params.max"));

        (await CancelAsync(guest, first.Id)).Expect(200);
        await HoldAsync(guest, third, Tomorrow16);
    }

    [Fact]
    public async Task Repeating_a_request_returns_the_first_result()
    {
        var pitch = await PitchAsync();
        var guest = await App.GuestAsync();
        var body = HoldBody(pitch, Tomorrow16, 1, "hold-request-1");
        var first = (await guest.PostAsync("pitch-bookings", body)).Read<PitchBookingView>(201);

        Assert.Equal(first.Id, (await guest.PostAsync("pitch-bookings", body)).Read<PitchBookingView>(201).Id);
        (await guest.PostAsync("pitch-bookings", HoldBody(pitch, Tomorrow16, 2, "hold-request-1"))).ExpectProblem(409, "request_mismatch");
        (await guest.PostAsync("pitch-bookings", HoldBody(pitch, Tomorrow16, 1, "short"))).ExpectInvalid("requestId");

        var checkout = CheckoutBody("checkout-request-1");
        var pending = (await guest.PostAsync($"pitch-bookings/{first.Id}/checkout", checkout)).Read<PitchBookingView>();
        var again = (await guest.PostAsync($"pitch-bookings/{first.Id}/checkout", checkout)).Read<PitchBookingView>();
        Assert.Equal((pending.Payment!.Id, pending.Version), (again.Payment!.Id, again.Version));

        var cancel = new { requestId = "cancel-request-1" };
        (await guest.PostAsync($"pitch-bookings/{first.Id}/cancel", cancel)).Expect(200);
        Assert.Equal("cancelled", (await guest.PostAsync($"pitch-bookings/{first.Id}/cancel", cancel)).Read<PitchBookingView>().Status);
    }

    [Fact]
    public async Task Checkout_names_every_field_that_is_wrong()
    {
        var guest = await App.GuestAsync();
        var held = await HoldAsync(guest, await PitchAsync(), Tomorrow16);
        var path = $"pitch-bookings/{held.Id}/checkout";

        var empty = await guest.PostAsync(path, new { requestId = Id() });
        empty.ExpectInvalid("contact.name", "required");
        empty.ExpectInvalid("contact.phone", "invalid_phone");
        var wrong = await guest.PostAsync(path, new
        {
            contact = new { name = " ", phone = "12" }, players = 0, acceptance = new { terms = true, termsVersion = "2026-12-24.2" }, requestId = Id(),
        });
        wrong.ExpectInvalid("contact.name", "required");
        wrong.ExpectInvalid("contact.phone", "invalid_phone");
        wrong.ExpectInvalid("players", "out_of_range");
        // AP-4
        (await guest.PostAsync(path, CheckoutBody(note: new string('x', 201)))).ExpectInvalid("note", "too_long");
        (await guest.PostAsync(path, CheckoutBody(note: new string('x', 200)))).Expect(200);
    }

    [Fact]
    public async Task Checkout_needs_the_consent_to_the_current_terms()
    {
        var guest = await App.GuestAsync();
        var held = await HoldAsync(guest, await PitchAsync(), Tomorrow16);
        object Body(object? acceptance) => new { contact = new { name = "Test Player", phone = "+447700900111" }, acceptance, requestId = Id() };
        var path = $"pitch-bookings/{held.Id}/checkout";

        (await guest.PostAsync(path, Body(null))).ExpectInvalid("acceptance", "required");
        (await guest.PostAsync(path, Body(new { terms = false, termsVersion = "2026-12-24.2" }))).ExpectInvalid("acceptance.terms");
        Assert.Equal("2026-12-24.2", (await guest.PostAsync(path, Body(new { terms = true, termsVersion = "2025-01" }))).Text("params.current"));

        var untouched = await ReadAsync(guest, held.Id);
        Assert.Equal(("held", null), (untouched.Status, untouched.Contact));
    }

    [Fact]
    public async Task A_hold_stands_in_nobodys_way_once_its_time_is_up()
    {
        var pitch = await PitchAsync();
        var (slow, quick) = (await App.GuestAsync(), await App.GuestAsync());
        var held = await HoldAsync(slow, pitch, Tomorrow16);

        App.Clock.SetUtcNow(held.HoldExpiresAt!.Value);

        // The worker has not run; everybody sees the same already.
        Assert.Equal("expired", (await ReadAsync(slow, held.Id)).Status);
        Assert.Equal("free", await SlotStatusAsync(quick, pitch, Tomorrow16));
        (await slow.PostAsync($"pitch-bookings/{held.Id}/checkout", CheckoutBody())).ExpectProblem(409, "booking_not_payable");
        (await CancelAsync(slow, held.Id)).ExpectProblem(409, "booking_not_cancellable");
        await HoldAsync(quick, pitch, Tomorrow16);
        Assert.Equal("expired", await App.DbAsync(db => db.PitchBookings.Where(row => row.Id == held.Id).Select(row => row.Status).SingleAsync()));
    }

    [Fact]
    public async Task The_worker_writes_down_what_has_run_out()
    {
        var pitch = await PitchAsync();
        var guest = await App.GuestAsync();
        var held = await HoldAsync(guest, pitch, Tomorrow16);
        var pending = await CheckoutAsync(guest, (await HoldAsync(guest, await PitchAsync(), Tomorrow16)).Id);
        await App.ExpireAsync();
        Assert.Equal(("held", "pendingPayment"), ((await ReadAsync(guest, held.Id)).Status, (await ReadAsync(guest, pending.Id)).Status));

        App.Clock.Advance(TimeSpan.FromMinutes(11));
        Assert.True(await App.ExpireAsync() >= 2);

        var rows = await App.DbAsync(db => db.PitchBookings.Where(row => row.CustomerId == guest.UserId).Select(row => row.Status).ToListAsync());
        Assert.Equal(["expired", "expired"], rows);
        Assert.Equal(PaymentStatuses.Cancelled, (await ReadAsync(guest, pending.Id)).Payment!.Status);
        Assert.False(await App.DbAsync(db => db.PitchOccupancies.AnyAsync(row => row.BookingId == held.Id || row.BookingId == pending.Id)));
        Assert.Equal("system", await App.DbAsync(db => db.PitchBookingHistory.Where(row => row.BookingId == held.Id && row.To == "expired").Select(row => row.Actor).SingleAsync()));
        Assert.Equal(0, await App.ExpireAsync());
    }

    [Fact]
    public async Task A_payment_that_comes_too_late_changes_nothing()
    {
        var pitch = await PitchAsync();
        var guest = await App.GuestAsync();
        var pending = await CheckoutAsync(guest, (await HoldAsync(guest, pitch, Tomorrow16)).Id);

        App.Clock.SetUtcNow(pending.PaymentDueAt!.Value);
        (await PayAsync(guest, pending)).ExpectProblem(409, "payment_expired");
        await App.ExpireAsync();
        (await PayAsync(guest, pending)).ExpectProblem(409, "payment_expired");

        Assert.Equal("expired", (await ReadAsync(guest, pending.Id)).Status);
        Assert.Equal("free", await SlotStatusAsync(guest, pitch, Tomorrow16));
    }

    [Fact]
    public async Task The_payment_of_an_expired_booking_is_cancelled_for_everybody_at_once()
    {
        var guest = await App.GuestAsync();
        var pending = await CheckoutAsync(guest, (await HoldAsync(guest, await PitchAsync(), Tomorrow16)).Id);
        var staff = await App.StaffAsync();
        async Task<(string, string)[]> SeenAsync()
        {
            var (mine, desk) = (await ReadAsync(guest, pending.Id), await staff.GetAsync($"pitch-bookings/{pending.Id}"));
            return [(mine.Status, mine.Payment!.Status), (desk.Text("status")!, desk.Text("payment.status")!)];
        }

        App.Clock.SetUtcNow(pending.PaymentDueAt!.Value.AddSeconds(-1));
        Assert.All(await SeenAsync(), seen => Assert.Equal(("pendingPayment", "pending"), seen));

        // The worker has not been here yet, and what it writes down later changes nothing on the screen.
        App.Clock.SetUtcNow(pending.PaymentDueAt.Value.AddMilliseconds(1));
        Assert.All(await SeenAsync(), seen => Assert.Equal(("expired", "cancelled"), seen));
        await App.ExpireAsync();
        Assert.All(await SeenAsync(), seen => Assert.Equal(("expired", "cancelled"), seen));
    }

    [Fact]
    public async Task Cancelling_in_time_gives_everything_back()
    {
        var pitch = await PitchAsync();
        var guest = await App.GuestAsync();
        var booking = await ConfirmAsync(guest, pitch, Tomorrow16, 2);
        App.Clock.SetUtcNow(booking.CancelDeadlineAt.AddSeconds(-5));

        var cancelled = (await CancelAsync(guest, booking.Id, "Rain")).Read<PitchBookingView>();

        Assert.Equal(("cancelled", 78_750L, 0L), (cancelled.Status, cancelled.RefundedMinor, cancelled.RefundableMinor));
        Assert.Equal("refunded", cancelled.Payment!.Status);
        Assert.NotNull(cancelled.CancelledAt);
        Assert.Null(cancelled.ChangeNotice);
        Assert.Equal("free", await SlotStatusAsync(guest, pitch, Tomorrow16));
        Assert.Equal("Rain", await App.DbAsync(db => db.PitchBookingHistory.Where(row => row.BookingId == booking.Id && row.To == "cancelled").Select(row => row.Reason).SingleAsync()));
        (await CancelAsync(guest, booking.Id)).ExpectProblem(409, "booking_not_cancellable");
    }

    [Fact]
    public async Task After_the_deadline_a_paid_booking_stands()
    {
        var guest = await App.GuestAsync();
        var booking = await ConfirmAsync(guest, await PitchAsync(), Tomorrow16);
        App.Clock.SetUtcNow(booking.CancelDeadlineAt.AddSeconds(1));

        var late = await ReadAsync(guest, booking.Id);
        Assert.True(late is { CanCancel: false, CanReschedule: false, RefundableMinor: 0, CancellableAfterPayment: false });
        (await CancelAsync(guest, booking.Id)).ExpectProblem(409, "cancel_window_closed");
        Assert.Equal("confirmed", (await ReadAsync(guest, booking.Id)).Status);
    }

    [Fact]
    public async Task An_unpaid_booking_can_be_given_up_at_any_time()
    {
        var pitch = await PitchAsync();
        var guest = await App.GuestAsync();
        var pending = await CheckoutAsync(guest, (await HoldAsync(guest, pitch, Local("2027-01-19 13:00"))).Id);

        var cancelled = (await CancelAsync(guest, pending.Id)).Read<PitchBookingView>();

        Assert.Equal(("cancelled", null, "cancelled"), (cancelled.Status, cancelled.RefundedMinor, cancelled.Payment!.Status));
        (await PayAsync(guest, pending)).ExpectProblem(409, "payment_not_pending");
        Assert.Equal("free", await SlotStatusAsync(guest, pitch, Local("2027-01-19 13:00")));
    }

    [Fact]
    public async Task A_booking_completes_itself_when_it_is_over()
    {
        var guest = await App.GuestAsync();
        var booking = await ConfirmAsync(guest, await PitchAsync(), Tomorrow16);

        App.Clock.SetUtcNow(booking.EndsAt);
        Assert.Equal("completed", (await ReadAsync(guest, booking.Id)).Status);
        await App.ExpireAsync();

        Assert.Equal("completed", await App.DbAsync(db => db.PitchBookings.Where(row => row.Id == booking.Id).Select(row => row.Status).SingleAsync()));
        Assert.Equal("succeeded", (await ReadAsync(guest, booking.Id)).Payment!.Status);
        (await CancelAsync(guest, booking.Id)).ExpectProblem(409, "booking_not_cancellable");
    }

    [Fact]
    public async Task Somebody_elses_booking_does_not_exist()
    {
        var owner = await App.GuestAsync();
        var stranger = await App.MemberAsync();
        var booking = await ConfirmAsync(owner, await PitchAsync(), Tomorrow16);
        var path = $"pitch-bookings/{booking.Id}";

        (await stranger.GetAsync(path)).ExpectProblem(404, "not_found");
        (await CancelAsync(stranger, booking.Id)).ExpectProblem(404, "not_found");
        (await stranger.PostAsync($"{path}/checkout", CheckoutBody())).ExpectProblem(404, "not_found");
        (await stranger.PostAsync($"{path}/accept-change", new { requestId = Id() })).ExpectProblem(404, "not_found");
        (await stranger.PostAsync($"{path}/reschedule", new { startsAt = Tomorrow16, version = 1, requestId = Id() })).ExpectProblem(404, "not_found");
        (await PayAsync(stranger, booking)).ExpectProblem(404, "not_found");
        Assert.Empty((await stranger.GetAsync("pitch-bookings")).Read<Paged<PitchBookingView>>().Items);
        (await App.Visitor().GetAsync(path)).ExpectProblem(401, "unauthenticated");
        (await App.Visitor().PostAsync("pitch-bookings", HoldBody(booking.Pitch.Id, Tomorrow16))).ExpectProblem(401, "unauthenticated");
        Assert.Equal("confirmed", (await ReadAsync(owner, booking.Id)).Status);
    }

    [Fact]
    public async Task The_list_is_the_customers_own_newest_first()
    {
        var guest = await App.GuestAsync();
        var first = await ConfirmAsync(guest, await PitchAsync(), Tomorrow16);
        App.Clock.Advance(TimeSpan.FromMinutes(1));
        var second = await HoldAsync(guest, await PitchAsync(), Tomorrow16);

        var page = (await guest.GetAsync("pitch-bookings?pageSize=1")).Read<Paged<PitchBookingView>>();
        var next = (await guest.GetAsync("pitch-bookings?pageSize=1&page=2")).Read<Paged<PitchBookingView>>();

        Assert.Equal((2, second.Id), (page.Total, page.Items.Single().Id));
        Assert.Equal((first.Id, "succeeded"), (next.Items.Single().Id, next.Items.Single().Payment!.Status));
    }

    [Fact]
    public async Task A_customer_can_change_the_time_for_the_same_price()
    {
        var pitch = await PitchAsync();
        var guest = await App.GuestAsync();
        var booking = await ConfirmAsync(guest, pitch, Local("2027-01-20 10:00"), 2);
        Task<ApiResponse> To(string time, int version) => guest.PostAsync(
            $"pitch-bookings/{booking.Id}/reschedule", new { startsAt = Local(time), version, requestId = Id() });

        // One hour later overlaps the booking itself, which is not in its own way.
        var moved = (await To("2027-01-20 11:00", booking.Version)).Read<PitchBookingView>();

        Assert.Equal((Local("2027-01-20 11:00"), Local("2027-01-20 13:00")), (moved.StartsAt, moved.EndsAt));
        Assert.Equal(["11:00", "12:00"], moved.Lines.Select(line => line.LocalStart));
        Assert.Equal((booking.Pricing, "succeeded"), (moved.Pricing, moved.Payment!.Status));
        Assert.Equal(Local("2027-01-20 05:00"), moved.CancelDeadlineAt);
        Assert.Equal("free", await SlotStatusAsync(guest, pitch, Local("2027-01-20 10:00")));

        (await To("2027-01-20 14:00", booking.Version)).ExpectProblem(409, "version_conflict");
        (await To("2027-01-20 18:00", moved.Version)).ExpectProblem(409, "price_differs");
        (await To("2027-01-20 07:00", moved.Version)).ExpectProblem(422, "outside_opening_hours");
        await HoldAsync(await App.GuestAsync(), pitch, Local("2027-01-20 14:00"));
        (await To("2027-01-20 13:00", moved.Version)).ExpectProblem(409, "slot_unavailable");
        Assert.Equal(moved.StartsAt, (await ReadAsync(guest, booking.Id)).StartsAt);

        App.Clock.SetUtcNow(moved.CancelDeadlineAt.AddSeconds(1));
        (await To("2027-01-21 10:00", moved.Version)).ExpectProblem(409, "cancel_window_closed");
    }

    [Fact]
    public async Task New_prices_do_not_touch_a_booking()
    {
        var pitch = await PitchAsync();
        var guest = await App.GuestAsync();
        var held = await HoldAsync(guest, pitch, Tomorrow16);
        await App.DbAsync(db => db.Pitches.Where(row => row.Id == pitch).ExecuteUpdateAsync(set => set.SetProperty(row => row.PriceMinor, 90_000)));

        var pending = await CheckoutAsync(guest, held.Id);

        Assert.Equal(OffPeakTotal, pending.Payment!.AmountMinor);
        Assert.Equal(OffPeakTotal, pending.Pricing.TotalMinor);
    }
}
