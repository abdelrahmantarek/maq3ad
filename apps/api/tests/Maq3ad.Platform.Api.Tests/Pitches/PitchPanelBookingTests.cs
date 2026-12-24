using System.Text.Json;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Pitches;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Tests.Pitches;

public sealed class PitchPanelBookingTests(TestApp app) : PitchTest(app), IClassFixture<TestApp>
{
    private static readonly DateTimeOffset Ten = Local("2027-01-20 10:00");

    private Task<List<string>> AuditAsync(TestClient staff) => App.DbAsync(db => db.AuditEntries
        .Where(row => row.ActorId == staff.UserId).OrderBy(row => row.Id).Select(row => $"{row.Action} {row.SubjectCode} {row.Summary}").ToListAsync());

    [Fact]
    public async Task Staff_book_for_a_walk_in()
    {
        var pitch = await PitchAsync();
        var staff = await App.StaffAsync(StaffRoles.Staff);
        var body = ManualBody(pitch, Ten, 2, paid: true, name: "Omar Desk", note: "Brings his own ball");

        var response = await staff.PostAsync("pitch-bookings", body);

        response.Expect(201);
        Assert.Equal(("confirmed", "panel"), (response.Text("status"), response.Text("source")));
        Assert.Equal((2 * OffPeakTotal, 2 * OffPeakTotal), (response.Number("totalMinor"), response.Number("pricing.totalMinor")));
        Assert.Equal(("Omar Desk", "••• ••• 0222"), (response.Text("customer.name"), response.Text("customer.phoneMasked")));
        Assert.Equal(JsonValueKind.Null, response.At("customer.id").ValueKind);
        Assert.Equal("Brings his own ball", response.Text("note"));
        Assert.Equal(("onSite", "succeeded", 2 * OffPeakTotal), (response.Text("payment.provider"), response.Text("payment.status"), response.Number("refundableMinor")));
        Assert.True(response.At("paid").GetBoolean());
        Assert.Equal(("staff", "Test staff"), (response.At("history")[0].At("actor").GetString(), response.At("history")[0].At("actorName").GetString()));
        Assert.DoesNotContain("7700900222", response.Body);
        Assert.Equal("taken", await SlotStatusAsync(App.Visitor(), pitch, Ten));

        var code = response.Text("code");
        var slug = await App.DbAsync(db => db.Pitches.Where(row => row.Id == pitch).Select(row => row.Slug).SingleAsync());
        Assert.Equal([$"pitchBooking.create {code} {slug} 2027-01-20 10:00 to 12:00"], await AuditAsync(staff));
        Assert.Equal(code, (await staff.PostAsync("pitch-bookings", body)).Text("code"));
        Assert.Single(await AuditAsync(staff));
    }

    [Theory]
    [InlineData("2027-01-20 07:00", 1, 422, "outside_opening_hours")]
    [InlineData("2027-01-20 10:30", 1, 422, "invalid_slot_start")]
    [InlineData("2027-01-19 11:00", 1, 422, "slot_in_past")]
    [InlineData("2027-02-10 10:00", 1, 422, "too_far_ahead")]
    [InlineData("2027-01-20 10:00", 5, 422, "too_many_slots")]
    [InlineData("2027-01-20 14:00", 1, 409, "slot_unavailable")]
    public async Task Staff_follow_the_rules_of_customers(string start, int slots, int status, string code)
    {
        var pitch = await PitchAsync();
        await HoldAsync(await App.GuestAsync(), pitch, Local("2027-01-20 14:00"));

        (await (await App.StaffAsync()).PostAsync("pitch-bookings", ManualBody(pitch, Local(start), slots))).ExpectProblem(status, code);
    }

    [Fact]
    public async Task A_manual_booking_needs_a_contact_and_the_word_that_the_rules_were_explained()
    {
        var pitch = await PitchAsync();
        var staff = await App.StaffAsync();

        var response = await staff.PostAsync("pitch-bookings", new
        {
            pitchId = pitch, startsAt = Ten, slots = 1, customer = new { name = "", phone = "x" }, informedOfPolicies = false, requestId = Id(),
        });

        response.ExpectInvalid("customer.name", "required");
        response.ExpectInvalid("customer.phone", "invalid_phone");
        response.ExpectInvalid("paid", "required");
        response.ExpectInvalid("informedOfPolicies", "must_accept");
    }

    [Fact]
    public async Task A_move_keeps_the_price_and_asks_the_customer()
    {
        var (pitch, other) = (await PitchAsync(), await PitchAsync());
        var (staff, guest) = (await App.StaffAsync(), await App.GuestAsync());
        var booking = await ConfirmAsync(guest, pitch, Ten);

        // To an evening slot of another pitch: dearer, but nobody pays for a change that staff made.
        var evening = Local("2027-01-20 18:00");
        var moved = await staff.PostAsync($"pitch-bookings/{booking.Id}/move", MoveBody(evening, booking.Version, other));
        moved.Expect(200);
        Assert.Equal((OffPeakTotal, evening), (moved.Number("totalMinor"), moved.At("startsAt").GetDateTimeOffset()));
        Assert.Equal(other, moved.At("pitch.id").GetGuid());
        Assert.Equal("Floodlights are out", moved.At("history").EnumerateArray().Last().At("reason").GetString());

        var seen = await ReadAsync(guest, booking.Id);
        Assert.Equal((other, evening, "18:00"), (seen.Pitch.Id, seen.StartsAt, seen.Lines.Single().LocalStart));
        Assert.Equal(new ChangeNotice("moved", "Floodlights are out", seen.ChangeNotice!.At, Ten, true), seen.ChangeNotice);
        Assert.Equal("free", await SlotStatusAsync(guest, pitch, Ten));
        Assert.Equal("mine", await SlotStatusAsync(guest, other, evening));

        // Moved again before an answer: what the customer agreed to is still the first time.
        (await staff.PostAsync($"pitch-bookings/{booking.Id}/move", MoveBody(evening.AddHours(1), seen.Version))).Expect(200);
        Assert.Equal(Ten, (await ReadAsync(guest, booking.Id)).ChangeNotice!.PreviousStartsAt);

        var accepted = (await guest.PostAsync($"pitch-bookings/{booking.Id}/accept-change", new { requestId = Id() })).Read<PitchBookingView>();
        Assert.False(accepted.ChangeNotice!.NeedsAnswer);
        (await guest.PostAsync($"pitch-bookings/{booking.Id}/accept-change", new { requestId = Id() })).ExpectProblem(409, "no_pending_change");
    }

    [Fact]
    public async Task The_history_tells_what_changed_no_status_and_nothing_personal()
    {
        var (staff, guest) = (await App.StaffAsync(StaffRoles.Staff), await App.GuestAsync());
        var made = await staff.PostAsync("pitch-bookings", ManualBody(await PitchAsync(), Ten));
        made.Expect(201);
        var path = $"pitch-bookings/{made.Text("id")}";
        App.Clock.Advance(TimeSpan.FromMinutes(1));
        var corrected = await staff.PatchAsync(
            $"{path}/contact", new { name = "Nadia Example", phone = "+447700900333", version = made.Number("version") });
        corrected.Expect(200);
        App.Clock.Advance(TimeSpan.FromMinutes(1));
        var paid = await staff.PostAsync($"{path}/mark-paid", new { version = corrected.Number("version") });
        paid.Expect(200);

        Assert.Equal(
            ["confirmed - staff Test staff", "confirmed contactCorrected staff Test staff", "confirmed paid staff Test staff"], Told(paid));
        Assert.DoesNotContain("Nadia", paid.At("history").GetRawText());
        Assert.InRange(paid.At("history")[2].At("at").GetDateTimeOffset(), App.Now.AddSeconds(-30), App.Now);

        var booking = await ConfirmAsync(guest, await PitchAsync(), Ten);
        (await staff.PostAsync($"pitch-bookings/{booking.Id}/move", MoveBody(Ten.AddHours(1), booking.Version))).Expect(200);
        (await guest.PostAsync($"pitch-bookings/{booking.Id}/accept-change", new { requestId = Id() })).Expect(200);
        var seen = await staff.GetAsync($"pitch-bookings/{booking.Id}");
        Assert.Equal(["confirmed - staff Test staff", "confirmed changeAccepted customer "], Told(seen).TakeLast(2));
        Assert.Equal(["confirmed > confirmed by staff", "confirmed > confirmed by customer"], Steps(seen).TakeLast(2));

        // A new time the customer picks is a move of their own and no answer.
        (await guest.PostAsync($"pitch-bookings/{booking.Id}/reschedule",
            new { startsAt = Ten.AddHours(3), version = seen.Number("version"), requestId = Id() })).Expect(200);
        Assert.Equal("confirmed - customer ", Told(await staff.GetAsync($"pitch-bookings/{booking.Id}")).Last());

        static List<string> Told(ApiResponse response) => [.. response.At("history").EnumerateArray().Select(row =>
            $"{row.At("to").GetString()} {row.At("event").GetString() ?? "-"} {row.At("actor").GetString()} {row.At("actorName").GetString()}")];
    }

    [Fact]
    public async Task A_customer_who_was_moved_may_cancel_after_the_deadline_until_they_accept()
    {
        var pitch = await PitchAsync();
        var (staff, guest) = (await App.StaffAsync(), await App.GuestAsync());
        var (first, second) = (await ConfirmAsync(guest, pitch, Ten), await ConfirmAsync(guest, pitch, Ten.AddHours(3)));
        foreach (var booking in new[] { first, second })
        {
            (await staff.PostAsync($"pitch-bookings/{booking.Id}/move", MoveBody(booking.StartsAt.AddHours(1), booking.Version))).Expect(200);
        }

        App.Clock.SetUtcNow(Ten);
        Assert.True((await ReadAsync(guest, first.Id)) is { CanCancel: true, RefundableMinor: OffPeakTotal });
        Assert.Equal(OffPeakTotal, (await CancelAsync(guest, first.Id)).Read<PitchBookingView>().RefundedMinor);

        (await guest.PostAsync($"pitch-bookings/{second.Id}/accept-change", new { requestId = Id() })).Expect(200);
        (await CancelAsync(guest, second.Id)).ExpectProblem(409, "cancel_window_closed");
    }

    [Fact]
    public async Task A_move_checks_version_time_and_reason()
    {
        var pitch = await PitchAsync();
        var (staff, guest) = (await App.StaffAsync(), await App.GuestAsync());
        var booking = await ConfirmAsync(guest, pitch, Ten, 2);
        await HoldAsync(await App.GuestAsync(), pitch, Local("2027-01-20 15:00"));
        var path = $"pitch-bookings/{booking.Id}/move";

        (await staff.PostAsync(path, MoveBody(Ten.AddHours(2), booking.Version - 1))).ExpectProblem(409, "version_conflict");
        (await staff.PostAsync(path, MoveBody(Local("2027-01-20 14:00"), booking.Version))).ExpectProblem(409, "slot_unavailable");
        (await staff.PostAsync(path, MoveBody(Local("2027-01-20 23:00"), booking.Version))).ExpectProblem(422, "outside_opening_hours");
        (await staff.PostAsync(path, MoveBody(Ten, booking.Version))).ExpectInvalid("startsAt");
        (await staff.PostAsync(path, MoveBody(Ten.AddHours(2), booking.Version, reason: " "))).ExpectInvalid("reason", "required");
        (await staff.PostAsync(path, MoveBody(Ten.AddHours(2), booking.Version, Guid.NewGuid()))).ExpectProblem(404, "not_found");
        (await staff.PostAsync($"pitch-bookings/{Guid.NewGuid()}/move", MoveBody(Ten, 1))).ExpectProblem(404, "not_found");
        Assert.Equal((Ten, null), ((await ReadAsync(guest, booking.Id)).StartsAt, (await ReadAsync(guest, booking.Id)).ChangeNotice));

        // By one hour, over its own old time.
        (await staff.PostAsync(path, MoveBody(Ten.AddHours(1), booking.Version))).Expect(200);

        var held = await HoldAsync(guest, await PitchAsync(), Ten);
        (await staff.PostAsync($"pitch-bookings/{held.Id}/move", MoveBody(Ten.AddHours(1), held.Version))).ExpectProblem(409, "booking_not_movable");
    }

    [Fact]
    public async Task AP3_a_cancellation_by_staff_refunds_everything_and_says_why()
    {
        var pitch = await PitchAsync();
        var guest = await App.GuestAsync();
        var booking = await ConfirmAsync(guest, pitch, Ten, 2);
        // Long after the customer's own deadline.
        App.Clock.SetUtcNow(Ten.AddMinutes(-10));
        var staff = await App.StaffAsync();
        var path = $"pitch-bookings/{booking.Id}/cancel";

        (await staff.PostAsync(path, new { reason = "", version = booking.Version, requestId = Id() })).ExpectInvalid("reason", "required");
        (await staff.PostAsync(path, new { reason = "Flooded", version = booking.Version + 7, requestId = Id() })).ExpectProblem(409, "version_conflict");
        var cancelled = await staff.PostAsync(path, new { reason = "Flooded", version = booking.Version, requestId = Id() });

        cancelled.Expect(200);
        Assert.Equal(("cancelled", 2 * OffPeakTotal, 0L), (cancelled.Text("status"), cancelled.Number("refundedMinor"), cancelled.Number("refundableMinor")));
        Assert.Equal("refunded", cancelled.Text("payment.status"));
        var seen = await ReadAsync(guest, booking.Id);
        Assert.Equal(("cancelled", 2 * OffPeakTotal), (seen.Status, seen.RefundedMinor));
        Assert.Equal(("cancelledByStaff", "Flooded", false), (seen.ChangeNotice!.Kind, seen.ChangeNotice.Reason, seen.ChangeNotice.NeedsAnswer));
        // The reason is the customer's to read, not the log's.
        Assert.Equal([$"pitchBooking.cancel {booking.Code} {Money.Text(2 * OffPeakTotal)} refunded"], await AuditAsync(staff));
        (await staff.PostAsync(path, new { reason = "Again", version = seen.Version, requestId = Id() })).ExpectProblem(409, "booking_not_cancellable");
    }

    [Fact]
    public async Task AP3_a_block_never_pushes_a_booking_out()
    {
        var pitch = await PitchAsync();
        var (staff, guest) = (await App.StaffAsync(), await App.GuestAsync());
        var confirmed = await ConfirmAsync(guest, pitch, Ten);
        var held = await HoldAsync(await App.GuestAsync(), pitch, Ten.AddHours(2));
        var block = BlockBody(pitch, Ten.AddHours(-1), Ten.AddHours(4));

        var refused = await staff.PostAsync("pitch-blocks", block);
        refused.ExpectProblem(409, "slot_unavailable");
        Assert.Equal([confirmed.Code, held.Code], refused.At("params.bookings").EnumerateArray().Select(code => code.GetString()));

        (await staff.PostAsync($"pitch-bookings/{confirmed.Id}/cancel", new { reason = "New turf", version = confirmed.Version, requestId = Id() })).Expect(200);
        App.Clock.SetUtcNow(held.HoldExpiresAt!.Value);
        // The hold has run out by now; the refused request can be repeated with the same id.
        var made = await staff.PostAsync("pitch-blocks", block);
        made.Expect(201);
        Assert.Equal(("New turf", "Test admin"), (made.Text("reason"), made.Text("createdBy")));
        Assert.Equal(made.Text("id"), (await staff.PostAsync("pitch-blocks", block)).Text("id"));
        Assert.Equal("blocked", await SlotStatusAsync(guest, pitch, Ten));
        (await guest.PostAsync("pitch-bookings", HoldBody(pitch, Ten))).ExpectProblem(409, "slot_unavailable");
        (await staff.PostAsync("pitch-blocks", BlockBody(pitch, Ten, Ten.AddHours(1)))).ExpectProblem(409, "slot_unavailable");

        (await staff.DeleteAsync($"pitch-blocks/{made.Text("id")}")).Expect(204);
        (await staff.DeleteAsync($"pitch-blocks/{made.Text("id")}")).ExpectProblem(404, "not_found");
        await HoldAsync(guest, pitch, Ten);
        Assert.Equal(["pitchBooking.cancel", "pitchBlock.create", "pitchBlock.delete"], (await AuditAsync(staff)).Select(entry => entry.Split(' ')[0]));
    }

    [Fact]
    public async Task A_block_has_a_sensible_length()
    {
        var pitch = await PitchAsync();
        var staff = await App.StaffAsync();

        (await staff.PostAsync("pitch-blocks", BlockBody(pitch, Ten, Ten))).ExpectInvalid("endsAt", "out_of_range");
        (await staff.PostAsync("pitch-blocks", BlockBody(pitch, Ten, Ten.AddDays(32)))).ExpectInvalid("endsAt", "out_of_range");
        (await staff.PostAsync("pitch-blocks", BlockBody(pitch, Ten.AddDays(-3), Ten.AddDays(-2)))).ExpectInvalid("endsAt", "out_of_range");
        (await staff.PostAsync("pitch-blocks", BlockBody(Guid.NewGuid(), Ten, Ten.AddHours(1)))).ExpectProblem(404, "not_found");
    }

    [Fact]
    public async Task Money_can_be_taken_at_the_desk_later()
    {
        var staff = await App.StaffAsync();
        var made = await staff.PostAsync("pitch-bookings", ManualBody(await PitchAsync(), Ten));
        var path = $"pitch-bookings/{made.Text("id")}/mark-paid";
        Assert.Equal((false, JsonValueKind.Null), (made.At("paid").GetBoolean(), made.At("payment").ValueKind));

        (await staff.PostAsync(path, new { })).ExpectInvalid("version", "required");
        (await staff.PostAsync(path, new { version = 99 })).ExpectProblem(409, "version_conflict");
        var paid = await staff.PostAsync(path, new { version = made.Number("version") });

        paid.Expect(200);
        Assert.Equal((true, "onSite", OffPeakTotal), (paid.At("paid").GetBoolean(), paid.Text("payment.provider"), paid.Number("refundableMinor")));
        (await staff.PostAsync(path, new { version = paid.Number("version") })).ExpectProblem(409, "already_paid");

        var cancelled = await staff.PostAsync($"pitch-bookings/{made.Text("id")}/cancel", new { reason = "Rain", version = paid.Number("version"), requestId = Id() });
        Assert.Equal((OffPeakTotal, false), (cancelled.Number("refundedMinor"), cancelled.At("paid").GetBoolean()));
        var (code, amount) = (made.Text("code"), Money.Text(OffPeakTotal));
        Assert.Equal([$"pitchBooking.markPaid {code} {amount}", $"pitchBooking.cancel {code} {amount} refunded"], (await AuditAsync(staff)).Skip(1));
    }

    [Fact]
    public async Task Attendance_is_recorded_once_the_time_has_come()
    {
        var pitch = await PitchAsync();
        var (staff, guest) = (await App.StaffAsync(), await App.GuestAsync());
        var (came, missing) = (await ConfirmAsync(guest, pitch, Ten), await ConfirmAsync(guest, pitch, Ten.AddHours(1)));
        (await staff.PostAsync($"pitch-bookings/{came.Id}/complete", new { version = came.Version })).ExpectProblem(409, "attendance_not_open");

        App.Clock.SetUtcNow(Ten.AddMinutes(10));
        staff = await App.StaffAsync();   // the first shift's session has ended
        Assert.Equal("completed", (await staff.PostAsync($"pitch-bookings/{came.Id}/complete", new { version = came.Version })).Text("status"));
        App.Clock.SetUtcNow(Ten.AddMinutes(80));
        Assert.Equal("noShow", (await staff.PostAsync($"pitch-bookings/{missing.Id}/no-show", new { version = missing.Version })).Text("status"));

        await App.ExpireAsync();
        Assert.Equal(("completed", "noShow"), ((await ReadAsync(guest, came.Id)).Status, (await ReadAsync(guest, missing.Id)).Status));
        Assert.Equal("succeeded", (await ReadAsync(guest, missing.Id)).Payment!.Status);
    }

    private static async Task<DateTimeOffset?> OpenUntilAsync(TestClient staff, Guid bookingId)
    {
        var until = (await staff.GetAsync($"pitch-bookings/{bookingId}")).At("attendanceOpenUntil");
        return until.ValueKind == JsonValueKind.Null ? null : until.GetDateTimeOffset();
    }

    private static Task<ApiResponse> DecideAsync(TestClient staff, Guid bookingId, string decision, long version) =>
        staff.PostAsync($"pitch-bookings/{bookingId}/{decision}", new { version });

    private static List<string> Steps(ApiResponse booking) => [.. booking.At("history").EnumerateArray()
        .Select(row => $"{row.At("from").GetString()} > {row.At("to").GetString()} by {row.At("actor").GetString()}")];

    /// <summary>Whether or not the worker has already written the end of the booking down.</summary>
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task A_no_show_is_recorded_after_the_end(bool settled)
    {
        var guest = await App.GuestAsync();
        var booking = await ConfirmAsync(guest, await PitchAsync(), Ten);
        App.Clock.SetUtcNow(booking.EndsAt.AddMinutes(1));
        if (settled)
        {
            await App.ExpireAsync();
        }

        var staff = await App.StaffAsync(StaffRoles.Staff);
        var over = await staff.GetAsync($"pitch-bookings/{booking.Id}");
        Assert.Equal("completed", over.Text("status"));
        Assert.Equal(booking.EndsAt.AddHours(24), over.At("attendanceOpenUntil").GetDateTimeOffset());
        Assert.Equal("completed", (await ReadAsync(guest, booking.Id)).Status);

        var absent = await DecideAsync(staff, booking.Id, "no-show", over.Number("version"));

        absent.Expect(200);
        Assert.Equal(("noShow", JsonValueKind.Null), (absent.Text("status"), absent.At("attendanceOpenUntil").ValueKind));
        Assert.Equal(settled ? ["confirmed > completed by system", "completed > noShow by staff"] : ["confirmed > noShow by staff"], Steps(absent).Skip(3));
        // Nothing about the money changes, and the worker leaves the decision alone.
        Assert.Equal(("succeeded", 0L, JsonValueKind.Null), (absent.Text("payment.status"), absent.Number("refundableMinor"), absent.At("refundedMinor").ValueKind));
        await App.ExpireAsync();
        var seen = await ReadAsync(guest, booking.Id);
        Assert.Equal(("noShow", "succeeded", false, 0L), (seen.Status, seen.Payment!.Status, seen.CanCancel, seen.RefundableMinor));
        // It was the one decision there is.
        foreach (var decision in new[] { "complete", "no-show" })
        {
            (await DecideAsync(staff, booking.Id, decision, seen.Version)).ExpectProblem(409, "attendance_not_open");
        }

        Assert.Equal([$"pitchBooking.noShow {booking.Code} "], await AuditAsync(staff));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Staff_confirm_after_the_end_that_the_customer_came(bool settled)
    {
        var booking = await ConfirmAsync(await App.GuestAsync(), await PitchAsync(), Ten);
        App.Clock.SetUtcNow(booking.EndsAt.AddHours(24).AddMinutes(-1));
        if (settled)
        {
            await App.ExpireAsync();
        }

        var staff = await App.StaffAsync();
        var version = (await staff.GetAsync($"pitch-bookings/{booking.Id}")).Number("version");

        var came = await DecideAsync(staff, booking.Id, "complete", version);

        came.Expect(200);
        Assert.Equal(("completed", JsonValueKind.Null, version + 1), (came.Text("status"), came.At("attendanceOpenUntil").ValueKind, came.Number("version")));
        Assert.Equal(settled ? ["confirmed > completed by system", "completed > completed by staff"] : ["confirmed > completed by staff"], Steps(came).Skip(3));
        (await DecideAsync(staff, booking.Id, "no-show", version)).ExpectProblem(409, "version_conflict");
        (await DecideAsync(staff, booking.Id, "no-show", version + 1)).ExpectProblem(409, "attendance_not_open");
        Assert.Equal([$"pitchBooking.complete {booking.Code} "], await AuditAsync(staff));
    }

    [Fact]
    public async Task Attendance_is_closed_before_the_start_and_a_day_after_the_end()
    {
        var pitch = await PitchAsync();
        var guest = await App.GuestAsync();
        var (booking, early, cancelled) = (await ConfirmAsync(guest, pitch, Ten), await ConfirmAsync(guest, pitch, Ten.AddHours(1)), await ConfirmAsync(guest, pitch, Ten.AddHours(2)));
        (await CancelAsync(guest, cancelled.Id)).Expect(200);
        async Task RefusedAsync(TestClient staff, Guid id)
        {
            Assert.Null(await OpenUntilAsync(staff, id));
            var version = (await staff.GetAsync($"pitch-bookings/{id}")).Number("version");
            (await DecideAsync(staff, id, "complete", version)).ExpectProblem(409, "attendance_not_open");
            (await DecideAsync(staff, id, "no-show", version)).ExpectProblem(409, "attendance_not_open");
        }

        App.Clock.SetUtcNow(Ten.AddMinutes(-1));
        await RefusedAsync(await App.StaffAsync(), booking.Id);

        App.Clock.SetUtcNow(Ten);
        Assert.Equal(booking.EndsAt.AddHours(24), await OpenUntilAsync(await App.StaffAsync(), booking.Id));

        // Decided while they are still playing: that is final after the end as well.
        App.Clock.SetUtcNow(early.StartsAt.AddMinutes(5));
        var staff = await App.StaffAsync();
        (await DecideAsync(staff, early.Id, "complete", early.Version)).Expect(200);
        await RefusedAsync(staff, early.Id);
        App.Clock.SetUtcNow(early.EndsAt.AddMinutes(1));
        await RefusedAsync(staff, early.Id);
        await RefusedAsync(staff, cancelled.Id);

        App.Clock.SetUtcNow(booking.EndsAt.AddHours(24).AddMinutes(1));
        await RefusedAsync(await App.StaffAsync(), booking.Id);
        await App.ExpireAsync();
        await RefusedAsync(await App.StaffAsync(), booking.Id);
        Assert.Equal("completed", (await ReadAsync(guest, booking.Id)).Status);
    }

    [Fact]
    public async Task Revealing_a_phone_leaves_a_trace()
    {
        var (staff, guest) = (await App.StaffAsync(StaffRoles.Staff), await App.GuestAsync());
        var booking = await ConfirmAsync(guest, await PitchAsync(), Ten);
        var detail = await staff.GetAsync($"pitch-bookings/{booking.Id}");
        Assert.Equal("••• ••• 0111", detail.Text("customer.phoneMasked"));
        Assert.Equal(guest.UserId, detail.At("customer.id").GetGuid());
        Assert.DoesNotContain("7700900111", detail.Body);

        Assert.Equal("+447700900111", (await staff.PostAsync($"pitch-bookings/{booking.Id}/reveal-phone")).Text("phone"));

        Assert.Equal([$"pitchBooking.revealPhone {booking.Code} "], await AuditAsync(staff));
        var held = await HoldAsync(guest, await PitchAsync(), Ten);
        (await staff.PostAsync($"pitch-bookings/{held.Id}/reveal-phone")).ExpectProblem(404, "not_found");
    }

    [Fact]
    public async Task Customers_cannot_use_the_panel()
    {
        var pitch = await PitchAsync();
        var guest = await App.GuestAsync();
        foreach (var path in new[] { "calendar", "calendar/month?month=2027-01", "pitches", "facilities", "pitches/overview", $"pitch-bookings/{pitch}" })
        {
            (await guest.GetAsync($"/api/panel/v1/{path}")).ExpectProblem(401, "unauthenticated");
            (await App.Visitor("api/panel/v1").GetAsync(path)).ExpectProblem(401, "unauthenticated");
        }

        (await guest.PostAsync("/api/panel/v1/pitch-bookings", ManualBody(pitch, Ten))).ExpectProblem(401, "unauthenticated");
        (await (await App.StaffAsync()).PostAsync("/api/app/v1/pitch-bookings", HoldBody(pitch, Ten))).ExpectProblem(401, "unauthenticated");
    }
}
