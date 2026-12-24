using System.Text.Json;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Pitches;
using Maq3ad.Platform.Api.Schedule;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Pitches;

/// <summary>What the pitches hand to the shared parts: the schedule, the account's data and the customer file.</summary>
public sealed class PitchSeamTests(TestApp app) : PitchTest(app), IClassFixture<TestApp>
{
    private static readonly DateTimeOffset Friday = Local("2027-01-22 10:00");

    private Task<T> LifecycleAsync<T>(Func<AccountLifecycle, Task<T>> work) =>
        App.UseAsync(services => work(services.GetRequiredService<AccountLifecycle>()));

    private Task<IReadOnlyList<ScheduleItem>> ScheduleAsync(TestClient customer, ScheduleFilter? filter = null) => App.UseAsync(services =>
        services.GetServices<IScheduleSource>().Single(source => source.Kind == ScheduleKinds.Pitch)
            .ListAsync(customer.UserId, filter ?? new ScheduleFilter(), CancellationToken.None));

    [Fact]
    public async Task The_schedule_shows_the_place_the_time_and_the_deadline()
    {
        var pitch = await PitchAsync(name: "North Court", nameAr: "الملعب الشمالي");
        var guest = await App.GuestAsync();
        var confirmed = await ConfirmAsync(guest, pitch, Friday, 2);
        var held = await HoldAsync(guest, pitch, Friday.AddDays(1));

        var items = (await ScheduleAsync(guest)).ToDictionary(item => item.Id);

        var item = items[confirmed.Id];
        Assert.Equal((confirmed.Code, "confirmed", 2, confirmed.Pricing.TotalMinor), (item.Code, item.Status, item.Quantity, item.TotalMinor));
        Assert.Equal((Friday, Friday.AddHours(2), "Asia/Riyadh"), (item.StartsAt, item.EndsAt, item.TimeZone));
        Assert.Equal(("North Court", "الملعب الشمالي"), (item.Title.En, item.Title.Ar));
        Assert.EndsWith("Test Facility", item.Subtitle.En);
        Assert.Equal($"/bookings/pitches/{confirmed.Id}", item.Path);
        Assert.Null(item.DeadlineAt);
        // Responses are cut to milliseconds.
        Assert.Equal(held.HoldExpiresAt!.Value, items[held.Id].DeadlineAt!.Value, TimeSpan.FromMilliseconds(1));

        Assert.Equal([confirmed.Id], (await ScheduleAsync(guest, new(["confirmed"]))).Select(row => row.Id));
        Assert.Equal([held.Id], (await ScheduleAsync(guest, new(EndsAfter: Friday.AddHours(2)))).Select(row => row.Id));
        Assert.Equal([confirmed.Id], (await ScheduleAsync(guest, new(StartsBefore: Friday.AddHours(1)))).Select(row => row.Id));
        Assert.Empty(await ScheduleAsync(await App.GuestAsync()));

        // Time passes without the worker: the hold is over for the schedule as well.
        App.Clock.SetUtcNow(held.HoldExpiresAt.Value.AddMilliseconds(1));
        Assert.Equal([held.Id], (await ScheduleAsync(guest, new(["expired"]))).Select(row => row.Id));
    }

    [Fact]
    public async Task The_schedule_tells_a_cancelled_booking_from_a_hold_that_was_given_up()
    {
        var (pitch, other) = (await PitchAsync(), await PitchAsync());
        var guest = await App.GuestAsync();
        var confirmed = await ConfirmAsync(guest, pitch, Friday);
        // A customer has one open hold per pitch.
        var held = await HoldAsync(guest, pitch, Friday.AddHours(2));
        var pending = await CheckoutAsync(guest, (await HoldAsync(guest, other, Friday)).Id);
        async Task<Dictionary<Guid, (string, DateTimeOffset?)>> StatesAsync() =>
            (await guest.GetAsync("me/schedule?scope=all")).Read<SchedulePage>().Items.ToDictionary(item => item.Id, item => (item.Status, item.ConfirmedAt));

        Assert.NotNull(confirmed.ConfirmedAt);
        var states = await StatesAsync();
        Assert.Equal(("confirmed", confirmed.ConfirmedAt), states[confirmed.Id]);
        Assert.Equal((("held", null), ("pendingPayment", null)), (states[held.Id], states[pending.Id]));

        foreach (var id in new[] { confirmed.Id, held.Id, pending.Id })
        {
            (await CancelAsync(guest, id)).Expect(200);
        }

        states = await StatesAsync();
        Assert.Equal(("cancelled", confirmed.ConfirmedAt), states[confirmed.Id]);
        Assert.Equal((("cancelled", null), ("cancelled", null)), (states[held.Id], states[pending.Id]));
    }

    [Fact]
    public async Task The_schedule_says_what_staff_changed_until_it_is_answered()
    {
        var pitch = await PitchAsync();
        var (staff, guest) = (await App.StaffAsync(), await App.GuestAsync());
        var booking = await ConfirmAsync(guest, pitch, Friday);
        async Task<string?> NoticeAsync() => (await ScheduleAsync(guest)).Single().Notice;
        Assert.Null(await NoticeAsync());

        (await staff.PostAsync($"pitch-bookings/{booking.Id}/move", MoveBody(Friday.AddHours(1), booking.Version))).Expect(200);
        Assert.Equal("moved", await NoticeAsync());
        var accepted = (await guest.PostAsync($"pitch-bookings/{booking.Id}/accept-change", new { requestId = Id() })).Read<PitchBookingView>();
        Assert.Null(await NoticeAsync());

        (await staff.PostAsync($"pitch-bookings/{booking.Id}/cancel", new { reason = "Storm", version = accepted.Version, requestId = Id() })).Expect(200);
        Assert.Equal("cancelledByStaff", await NoticeAsync());
    }

    [Fact]
    public async Task AP4_erasing_an_account_leaves_the_booking_without_a_person()
    {
        var pitch = await PitchAsync();
        var member = await App.MemberAsync(name: "Account Holder");
        async Task<PitchBookingView> BookAsync(DateTimeOffset start)
        {
            var held = await HoldAsync(member, pitch, start);
            var pending = (await member.PostAsync($"pitch-bookings/{held.Id}/checkout",
                CheckoutBody(name: "Traceable Player", phone: "+447700900777", note: "Allergic to latex bibs"))).Read<PitchBookingView>();
            (await PayAsync(member, pending)).Expect(200);
            return await ReadAsync(member, held.Id);
        }

        var (near, far, past) = (await BookAsync(Friday), await BookAsync(Friday.AddDays(5)), await BookAsync(Local("2027-01-20 08:00")));
        var staff = await App.StaffAsync();
        var moved = await staff.PostAsync($"pitch-bookings/{far.Id}/move", MoveBody(Friday.AddDays(5).AddHours(1), far.Version, reason: "Traceable asked for shade"));
        moved.Expect(200);
        (await member.PostAsync($"pitch-bookings/{far.Id}/accept-change", new { requestId = Id() })).Expect(200);
        // Too late to cancel the near one, in time for the far one; the third was played.
        App.Clock.SetUtcNow(near.CancelDeadlineAt.AddMinutes(1));
        Assert.True(past.EndsAt < App.Now);

        var preview = await LifecycleAsync(lifecycle => lifecycle.PreviewErasureAsync(member.UserId, CancellationToken.None));
        Assert.Equal([(near.Code, 0L), (far.Code, OffPeakTotal)], preview.Items.Where(item => item.Kind == "pitch").Select(item => (item.Code, item.RefundMinor)));

        Assert.False((await LifecycleAsync(lifecycle => lifecycle.EraseAsync(member.UserId, DataRequestChannels.Customer, CancellationToken.None))).Failed);

        foreach (var trace in new[] { "Traceable", "7700900777", "latex", "Account Holder" })
        {
            Assert.Empty(await App.FindTextAsync(trace));
        }

        var rows = await App.DbAsync(db => db.PitchBookings.AsNoTracking().Where(row => row.CustomerId == member.UserId).ToDictionaryAsync(row => row.Id));
        Assert.Equal(("cancelled", null), (rows[near.Id].Status, rows[near.Id].RefundedMinor));
        Assert.Equal(("cancelled", OffPeakTotal), (rows[far.Id].Status, rows[far.Id].RefundedMinor));
        Assert.Equal("completed", rows[past.Id].StatusAt(App.Now));
        var payments = await App.DbAsync(db => db.Payments.AsNoTracking().Where(row => rows.Keys.Contains(row.SubjectId)).ToDictionaryAsync(row => row.SubjectId, row => row.Status));
        Assert.Equal(("succeeded", "refunded", "succeeded"), (payments[near.Id], payments[far.Id], payments[past.Id]));
        // Both times can be booked again.
        Assert.False(await App.DbAsync(db => db.PitchOccupancies.AnyAsync(row => row.BookingId == near.Id || row.BookingId == far.Id)));
    }

    [Fact]
    public async Task AP4_the_export_has_the_note_and_the_history()
    {
        var pitch = await PitchAsync();
        var guest = await App.GuestAsync();
        var booking = await ConfirmAsync(guest, pitch, Friday, note: "Left-handed goalkeeper");

        var export = await LifecycleAsync(lifecycle => lifecycle.ExportAsync(guest.UserId, DataRequestChannels.Customer, CancellationToken.None));

        var row = JsonSerializer.SerializeToElement(export.Value, Json.Options).GetProperty("pitchBookings")[0];
        Assert.Equal((booking.Code, "Left-handed goalkeeper", "Test Player", "+447700900111"),
            (row.At("code").GetString(), row.At("note").GetString(), row.At("contact.name").GetString(), row.At("contact.phone").GetString()));
        Assert.Equal(["held", "pendingPayment", "confirmed"], row.At("history").EnumerateArray().Select(step => step.At("to").GetString()));
        Assert.Equal("2026-12-24.2", row.At("termsVersion").GetString());
    }

    [Fact]
    public async Task Signing_in_brings_the_guests_bookings_along()
    {
        var pitch = await PitchAsync();
        var (guest, member) = (await App.GuestAsync(), await App.MemberAsync());
        var confirmed = await ConfirmAsync(guest, pitch, Friday);
        var pending = await CheckoutAsync(guest, (await HoldAsync(guest, pitch, Friday.AddHours(1))).Id);

        await LifecycleAsync(lifecycle => lifecycle.MergeAsync(guest.UserId, member.UserId, CancellationToken.None));

        Assert.Equal("confirmed", (await ReadAsync(member, confirmed.Id)).Status);
        Assert.Equal("mine", await SlotStatusAsync(member, pitch, Friday));
        (await PayAsync(member, pending)).Expect(200);
        Assert.Equal("confirmed", (await ReadAsync(member, pending.Id)).Status);
    }

    [Fact]
    public async Task Old_bookings_forget_who_made_them()
    {
        var pitch = await PitchAsync();
        var (staff, guest) = (await App.StaffAsync(), await App.GuestAsync());
        (await staff.PostAsync("pitch-bookings", ManualBody(pitch, Friday, name: "Forgettable Visitor", note: "Paid in coins"))).Expect(201);
        var recent = await staff.PostAsync("pitch-bookings", ManualBody(pitch, Friday.AddDays(3), name: "Memorable Visitor"));
        recent.Expect(201);
        var abandoned = await HoldAsync(guest, pitch, Friday.AddDays(4));
        (await guest.PostAsync($"pitch-bookings/{abandoned.Id}/checkout", CheckoutBody(name: "Undecided Visitor"))).Expect(200);
        App.Clock.SetUtcNow(Friday.AddDays(2));
        await App.ExpireAsync();

        var cutoffs = new StaleCutoffs(UnpaidBefore: Friday.AddDays(1), EndedBefore: Friday.AddDays(1));
        Assert.True(await LifecycleAsync(lifecycle => lifecycle.EraseStaleAsync(cutoffs, CancellationToken.None)) >= 2);

        Assert.Empty(await App.FindTextAsync("Forgettable"));
        Assert.Empty(await App.FindTextAsync("in coins"));
        Assert.Empty(await App.FindTextAsync("Undecided"));
        Assert.NotEmpty(await App.FindTextAsync("Memorable"));
        Assert.Equal(0, await LifecycleAsync(lifecycle => lifecycle.EraseStaleAsync(cutoffs, CancellationToken.None)));
    }

    [Fact]
    public async Task The_customer_file_lists_and_counts()
    {
        var pitch = await PitchAsync();
        var (guest, idle) = (await App.GuestAsync(), await App.GuestAsync());
        var booking = await ConfirmAsync(guest, pitch, Friday);
        App.Clock.Advance(TimeSpan.FromMinutes(5));
        var held = await HoldAsync(guest, pitch, Friday.AddHours(3));

        var (rows, summary) = await App.UseAsync(async services =>
        {
            var file = services.GetServices<ICustomerFileSource>().Single(source => source.Section == "pitchBookings");
            return (await file.ListAsync(guest.UserId, CancellationToken.None), await file.SummarizeAsync([guest.UserId, idle.UserId], CancellationToken.None));
        });

        var json = JsonSerializer.SerializeToElement(rows, Json.Options);
        Assert.Equal([held.Code, booking.Code], json.EnumerateArray().Select(row => row.At("code").GetString()));
        Assert.DoesNotContain("7700900111", json.GetRawText());
        Assert.Equal(1, summary[guest.UserId].Bookings);
        Assert.Equal(held.CreatedAt, summary[guest.UserId].LastActivityAt!.Value, TimeSpan.FromMilliseconds(1));
        Assert.False(summary.ContainsKey(idle.UserId));
    }

    [Fact]
    public async Task AC1_demo_mode_stores_nothing_a_visitor_typed()
    {
        await using var demo = await TestApp.StartAsync(settings => settings.Values["Demo:Enabled"] = "true");
        await new DemoBench(demo).CheckAsync();
    }

    private sealed class DemoBench(TestApp app) : PitchTest(app)
    {
        public async Task CheckAsync()
        {
            var pitch = await PitchAsync();
            var (staff, guest) = (await App.StaffAsync(), await App.GuestAsync());
            var held = await HoldAsync(guest, pitch, Friday);
            var body = CheckoutBody(name: "Realname Person", phone: "+201001234567", note: "Ring my doorbell");
            var pending = (await guest.PostAsync($"pitch-bookings/{held.Id}/checkout", body)).Read<PitchBookingView>();
            (await PayAsync(guest, pending)).Expect(200);
            (await CancelAsync(guest, held.Id, "My knee hurts")).Expect(200);
            var walkIn = await staff.PostAsync("pitch-bookings", new
            {
                pitchId = pitch, startsAt = Friday, slots = 1, customer = new { name = "Realname Visitor", phone = "+201007654321" },
                paid = true, note = "Net needs a repair", informedOfPolicies = true, requestId = Id(),
            });

            walkIn.Expect(201);
            var corrected = await staff.PatchAsync($"pitch-bookings/{walkIn.Text("id")}/contact",
                new { name = "Realname Corrected", phone = "+201007654322", version = walkIn.Number("version") });
            corrected.Expect(200);
            foreach (var typed in new[] { "Realname", "1001234567", "1007654321", "1007654322", "doorbell", "knee" })
            {
                Assert.Empty(await App.FindTextAsync(typed));
            }

            // Staff wrote this one.
            Assert.Equal("Net needs a repair", walkIn.Text("note"));
        }
    }
}
