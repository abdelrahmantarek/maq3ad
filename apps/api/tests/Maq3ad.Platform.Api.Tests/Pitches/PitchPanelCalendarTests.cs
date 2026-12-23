using System.Text.Json;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Pitches;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Tests.Pitches;

public sealed class PitchPanelCalendarTests(TestApp app) : PitchTest(app), IClassFixture<TestApp>
{
    private static readonly DateTimeOffset Ten = Local("2027-01-20 10:00");

    private static List<string?> Codes(ApiResponse calendar) => [.. calendar.At("events").EnumerateArray().Select(row => row.At("code").GetString())];

    [Fact]
    public async Task The_day_shows_bookings_holds_and_blocks()
    {
        var pitch = await PitchAsync();
        var (staff, guest, other) = (await App.StaffAsync(), await App.GuestAsync(), await App.GuestAsync());
        var confirmed = await ConfirmAsync(guest, pitch, Ten, note: "Bibs please");
        var held = await HoldAsync(other, pitch, Ten.AddHours(3));
        var gone = await HoldAsync(guest, pitch, Ten.AddHours(5));
        (await CancelAsync(guest, gone.Id)).Expect(200);
        (await staff.PostAsync("pitch-blocks", BlockBody(pitch, Ten.AddHours(6), Ten.AddHours(7)))).Expect(201);
        await HoldAsync(await App.GuestAsync(), pitch, Ten.AddDays(1));

        var day = await staff.GetAsync($"calendar?from=2027-01-20&days=1&pitchId={pitch}");

        day.Expect(200);
        Assert.Equal(("Africa/Cairo", "2027-01-20", 1L), (day.Text("timeZone"), day.Text("from"), day.Number("days")));
        var resource = day.At("resources").EnumerateArray().Single();
        Assert.Equal((pitch, 60), (resource.At("pitchId").GetGuid(), resource.At("slotMinutes").GetInt32()));
        Assert.Equal(("2027-01-20", "08:00", "24:00"), (resource.At("hours")[0].At("date").GetString(), resource.At("hours")[0].At("opens").GetString(), resource.At("hours")[0].At("closes").GetString()));
        Assert.Equal([confirmed.Code, held.Code], Codes(day));
        var (first, second) = (day.At("events")[0], day.At("events")[1]);
        Assert.Equal(("Test Player", "••• ••• 0111", "Bibs please", true), (first.At("customer.name").GetString(), first.At("customer.phoneMasked").GetString(), first.At("note").GetString(), first.At("paid").GetBoolean()));
        Assert.Equal(JsonValueKind.Null, second.At("customer").ValueKind);
        Assert.Equal(held.HoldExpiresAt, second.At("deadlineAt").GetDateTimeOffset());
        Assert.Equal("New turf", day.At("blocks")[0].At("reason").GetString());

        Assert.Equal([confirmed.Code, held.Code, gone.Code], Codes(await staff.GetAsync($"calendar?from=2027-01-20&pitchId={pitch}&includeEnded=true")));
        var week = await staff.GetAsync($"calendar?from=2027-01-20&days=7&pitchId={pitch}");
        Assert.Equal((3, 7), (Codes(week).Count, week.At("resources")[0].At("hours").GetArrayLength()));

        // The hold runs out: gone from the screen without waiting for the worker.
        App.Clock.SetUtcNow(held.HoldExpiresAt!.Value);
        Assert.Equal([confirmed.Code], Codes(await staff.GetAsync($"calendar?from=2027-01-20&pitchId={pitch}")));
    }

    [Fact]
    public async Task Polling_costs_nothing_until_something_changes()
    {
        var pitch = await PitchAsync();
        var staff = await App.StaffAsync();
        var path = $"calendar?from=2027-01-20&pitchId={pitch}";
        var first = await staff.GetAsync(path);
        var tag = first.Message.Headers.ETag!.ToString();
        App.Clock.Advance(TimeSpan.FromSeconds(15));

        var same = await staff.SendAsync(HttpMethod.Get, path, null, ("If-None-Match", tag));
        Assert.Equal((304, 0, tag), (same.Status, same.Bytes.Length, same.Message.Headers.ETag!.ToString()));

        await HoldAsync(await App.GuestAsync(), pitch, Ten);
        var changed = await staff.SendAsync(HttpMethod.Get, path, null, ("If-None-Match", tag));
        Assert.Equal(200, changed.Status);
        Assert.NotEqual(tag, changed.Message.Headers.ETag!.ToString());
        Assert.Single(Codes(changed));
    }

    [Theory]
    [InlineData("calendar?days=3", "days")]
    [InlineData("calendar?from=2199-01-01", "from")]
    [InlineData("calendar/month?month=2027-13", "month")]
    [InlineData("calendar/month", "month")]
    [InlineData("pitches/overview?days=12", "days")]
    public async Task Views_check_what_they_are_asked(string path, string field) =>
        (await (await App.StaffAsync()).GetAsync(path)).ExpectInvalid(field);

    [Fact]
    public async Task A_booking_after_midnight_is_shown_on_both_days_it_touches()
    {
        var pitch = await PitchAsync("20:00", "02:00");
        var staff = await App.StaffAsync();
        var made = await staff.PostAsync("pitch-bookings", ManualBody(pitch, Local("2027-01-20 23:00"), 2));
        made.Expect(201);

        foreach (var (date, count) in new[] { ("2027-01-19", 0), ("2027-01-20", 1), ("2027-01-21", 1), ("2027-01-22", 0) })
        {
            Assert.Equal(count, Codes(await staff.GetAsync($"calendar?from={date}&pitchId={pitch}")).Count);
        }

        var month = await staff.GetAsync($"calendar/month?month=2027-01&pitchId={pitch}");
        Assert.Equal((1, 0), (month.At("days")[19].At("bookings").GetInt32(), month.At("days")[20].At("bookings").GetInt32()));
    }

    [Fact]
    public async Task The_month_counts_what_was_sold_and_what_was_paid()
    {
        var pitch = await PitchAsync();
        var staff = await App.StaffAsync();
        (await staff.PostAsync("pitch-bookings", ManualBody(pitch, Ten, 2, paid: true))).Expect(201);
        (await staff.PostAsync("pitch-bookings", ManualBody(pitch, Ten.AddHours(4)))).Expect(201);
        await HoldAsync(await App.GuestAsync(), pitch, Ten.AddHours(6));
        (await staff.PostAsync("pitch-blocks", BlockBody(pitch, Local("2027-01-21 22:00"), Local("2027-01-22 09:00")))).Expect(201);

        var month = await staff.GetAsync($"calendar/month?month=2027-01&pitchId={pitch}");

        Assert.Equal(31, month.At("days").GetArrayLength());
        (string?, int, long, int) Day(int day) => (month.At("days")[day - 1].At("date").GetString(), month.At("days")[day - 1].At("bookings").GetInt32(),
            month.At("days")[day - 1].At("revenueMinor").GetInt64(), month.At("days")[day - 1].At("blocks").GetInt32());
        Assert.Equal(("2027-01-20", 2, 2 * OffPeakTotal, 0), Day(20));
        Assert.Equal(("2027-01-21", 0, 0, 1), Day(21));
        Assert.Equal(("2027-01-22", 0, 0, 1), Day(22));
        Assert.Equal(("2027-01-23", 0, 0, 0), Day(23));
    }

    [Fact]
    public async Task Search_finds_by_reference_and_name()
    {
        var pitch = await PitchAsync();
        var staff = await App.StaffAsync();
        var code = (await staff.PostAsync("pitch-bookings", ManualBody(pitch, Ten, name: "أحمد فؤاد"))).Text("code")!;
        (await staff.PostAsync("pitch-bookings", ManualBody(pitch, Ten.AddDays(2), name: "Someone Else"))).Expect(201);
        async Task<List<string?>> FindAsync(object search)
        {
            var response = await staff.PostAsync("pitch-bookings/search", search);
            response.Expect(200);
            return [.. response.At("items").EnumerateArray().Select(row => row.At("code").GetString())];
        }

        foreach (var q in new[] { code, code.Replace("-", "").ToLowerInvariant(), code[3..], "احمد", "فؤاد" })
        {
            Assert.Equal([code], await FindAsync(new { q, pitchId = pitch }));
        }

        Assert.Empty(await FindAsync(new { q = "nobody", pitchId = pitch }));
        Assert.Equal([code], await FindAsync(new { pitchId = pitch, from = "2027-01-20", to = "2027-01-20" }));
        Assert.Equal(2, (await FindAsync(new { pitchId = pitch, status = new[] { "confirmed" } })).Count);
        (await staff.PostAsync("pitch-bookings/search", new { status = new[] { "lost" } })).ExpectInvalid("status");

        // The filter knows what time has decided.
        App.Clock.SetUtcNow(Ten.AddHours(1));
        staff = await App.StaffAsync();
        Assert.Equal([code], await FindAsync(new { pitchId = pitch, status = new[] { "completed" } }));
        Assert.Single(await FindAsync(new { pitchId = pitch, status = new[] { "confirmed" } }));
    }

    [Fact]
    public async Task The_panel_knows_the_limits_of_a_booking()
    {
        var pitch = await PitchAsync(maxSlots: 3);
        var staff = await App.StaffAsync();

        var listed = (await staff.GetAsync("pitches")).Json.EnumerateArray().Single(row => row.At("id").GetGuid() == pitch);
        var changed = await staff.PatchAsync($"pitches/{pitch}", new { priceMinor = 31_000, version = 0 });

        changed.Expect(200);
        Assert.Equal((3, 14), (listed.At("maxSlots").GetInt32(), listed.At("bookAheadDays").GetInt32()));
        Assert.Equal((3L, 14L), (changed.Number("maxSlots"), changed.Number("bookAheadDays")));
        (await staff.PostAsync("pitch-bookings", ManualBody(pitch, Ten, 4))).ExpectProblem(422, "too_many_slots");
        (await staff.PostAsync("pitch-bookings", ManualBody(pitch, Ten.AddDays(14)))).ExpectProblem(422, "too_far_ahead");
        (await staff.PostAsync("pitch-bookings", ManualBody(pitch, Ten.AddDays(13), 3))).Expect(201);
    }

    [Fact]
    public async Task Prices_change_for_new_bookings_only()
    {
        var pitch = await PitchAsync();
        var (staff, guest) = (await App.StaffAsync(), await App.GuestAsync());
        var before = await ConfirmAsync(guest, pitch, Ten);
        var version = (await staff.GetAsync("pitches")).Json.EnumerateArray().Single(row => row.At("id").GetGuid() == pitch).At("version").GetInt32();
        Task<ApiResponse> ChangeAsync(object body) => staff.PatchAsync($"pitches/{pitch}", body);

        var changed = await ChangeAsync(new { priceMinor = 40_000, version });

        changed.Expect(200);
        var entry = await App.DbAsync(db => db.AuditEntries.SingleAsync(row => row.ActorId == staff.UserId));
        Assert.Equal(("pitch.update", $"pitch-{pitch:N}: PriceMinor"), (entry.Action, entry.Summary));
        Assert.Equal((42_000L, PeakTotal), (changed.Number("offPeak.totalMinor"), changed.Number("peak.totalMinor")));
        Assert.Equal(OffPeakTotal, (await ReadAsync(guest, before.Id)).Pricing.TotalMinor);
        Assert.Equal(42_000, (await HoldAsync(guest, pitch, Ten.AddHours(1))).Pricing.TotalMinor);
        (await ChangeAsync(new { priceMinor = 50_000, version })).ExpectProblem(409, "version_conflict");
        (await ChangeAsync(new { priceMinor = 0, version = version + 1 })).ExpectInvalid("priceMinor", "out_of_range");
        (await ChangeAsync(new { active = false })).ExpectInvalid("version", "required");
        (await staff.PatchAsync($"pitches/{Guid.NewGuid()}", new { version = 0 })).ExpectProblem(404, "not_found");
    }

    /// <summary>
    /// Lists show the last four digits only. If any other part of a number found its booking, trying digit after digit
    /// would give the whole number away without the trace that revealing it leaves.
    /// </summary>
    [Fact]
    public async Task Search_finds_a_phone_number_whole_or_by_its_last_four_digits_only()
    {
        var pitch = await PitchAsync();
        var staff = await App.StaffAsync(StaffRoles.Staff);
        var id = (await staff.PostAsync("pitch-bookings", ManualBody(pitch, Ten, phone: "+201001234567"))).At("id").GetGuid();
        // References have digits too; this one has none that a search below could find instead.
        await App.DbAsync(db => db.PitchBookings.Where(row => row.Id == id).ExecuteUpdateAsync(set => set.SetProperty(row => row.Code, "ML-PHNE-ONLY")));
        async Task<int> CountAsync(string q) =>
            (await staff.PostAsync("pitch-bookings/search", new { q, pitchId = pitch })).At("items").GetArrayLength();

        foreach (var q in new[] { "+201001234567", "00201001234567", "+20 100 123 4567", "01001234567", "0100-123-4567", "٠١٠٠١٢٣٤٥٦٧", "4567", " ٤٥٦٧ " })
        {
            Assert.True(await CountAsync(q) == 1, $"'{q}' should find the booking.");
        }

        foreach (var q in new[]
                 {
                     "1234", "2345", "3456", "0100", "2010",                    // four digits from elsewhere
                     "34567", "04567", "234567", "001234567", "1001234567",     // the last four and more
                     "7", "67", "567",                                          // fewer than the list shows
                     "0100123456", "+20100123456", "01001234568", "+4567",      // not quite the number
                     "Walk 4567", "4567 4567",
                 })
        {
            Assert.True(await CountAsync(q) == 0, $"'{q}' should find nothing.");
        }
    }

    [Fact]
    public async Task Only_admins_change_a_pitch()
    {
        var pitch = await PitchAsync();
        var (admin, desk) = (await App.StaffAsync(StaffRoles.Admin), await App.StaffAsync(StaffRoles.Staff));
        object[] changes =
        [
            new { priceMinor = 100, version = 0 },
            new { peakPriceMinor = 100, version = 0 },
            new { active = false, version = 0 },
            new { openingHours = Array.Empty<object>(), version = 0 },
            new { peakRules = Array.Empty<object>(), version = 0 },
            new { },
        ];

        foreach (var change in changes)
        {
            (await desk.PatchAsync($"pitches/{pitch}", change)).ExpectProblem(403, "forbidden");
        }

        var kept = await App.DbAsync(db => db.Pitches.AsNoTracking().SingleAsync(row => row.Id == pitch));
        Assert.Equal((30_000, 45_000, true, 0), (kept.PriceMinor, kept.PeakPriceMinor, kept.Active, kept.Version));
        (await admin.PatchAsync($"pitches/{pitch}", new { priceMinor = 32_000, version = 0 })).Expect(200);
    }

    [Fact]
    public async Task The_desk_runs_the_calendar()
    {
        var pitch = await PitchAsync();
        var desk = await App.StaffAsync(StaffRoles.Staff);

        var booked = await desk.PostAsync("pitch-bookings", ManualBody(pitch, Ten));
        booked.Expect(201);
        var path = $"pitch-bookings/{booked.Text("id")}";
        var moved = await desk.PostAsync($"{path}/move", MoveBody(Ten.AddHours(1), (int)booked.Number("version")));
        moved.Expect(200);
        (await desk.PostAsync($"{path}/cancel", new { reason = "Rain", version = moved.Number("version"), requestId = Id() })).Expect(200);
        var block = await desk.PostAsync("pitch-blocks", BlockBody(pitch, Ten, Ten.AddHours(1)));
        block.Expect(201);
        (await desk.DeleteAsync($"pitch-blocks/{block.Text("id")}")).Expect(204);

        var played = await desk.PostAsync("pitch-bookings", ManualBody(pitch, Ten));
        App.Clock.SetUtcNow(Ten.AddMinutes(10));
        desk = await App.StaffAsync(StaffRoles.Staff);   // the first shift's session has ended
        (await desk.PostAsync($"pitch-bookings/{played.Text("id")}/complete", new { version = played.Number("version") })).Expect(200);
        foreach (var page in new[] { "pitches", "facilities", "pitches/overview" })
        {
            (await desk.GetAsync(page)).Expect(200);
        }
    }

    [Fact]
    public async Task Opening_hours_are_checked_and_leave_bookings_alone()
    {
        var pitch = await PitchAsync();
        var (staff, guest) = (await App.StaffAsync(), await App.GuestAsync());
        var early = await ConfirmAsync(guest, pitch, Local("2027-01-20 08:00"));
        Task<ApiResponse> ChangeAsync(object body) => staff.PatchAsync($"pitches/{pitch}", body);
        static object[] Hours(params (int Weekday, string Opens, string Closes)[] days) =>
            [.. days.Select(day => new { weekday = day.Weekday, opens = day.Opens, closes = day.Closes })];

        (await ChangeAsync(new { openingHours = Hours((3, "10:00", "10:00")), version = 0 })).ExpectInvalid("openingHours", "invalid_time");
        (await ChangeAsync(new { openingHours = Hours((3, "10:00", "20:00"), (3, "21:00", "22:00")), version = 0 })).ExpectInvalid("openingHours", "duplicate_weekday");
        (await ChangeAsync(new { openingHours = Hours((3, "20:00", "09:00"), (4, "08:00", "22:00")), version = 0 })).ExpectInvalid("openingHours", "overlapping_hours");
        (await ChangeAsync(new { peakRules = new[] { new { weekdays = new[] { 9 }, from = "17:00", to = "24:00" } }, version = 0 })).ExpectInvalid("peakRules", "invalid_weekday");
        // Closed all week except Wednesday, from ten.
        (await ChangeAsync(new { openingHours = Hours((3, "10:00", "20:00")), version = 0 })).Expect(200);

        var days = (await guest.GetAsync($"pitches/{pitch}/availability?from=2027-01-20&days=2")).Read<Availability>().Days;
        Assert.Equal((10, false, true), (days[0].Slots.Count, days[0].Closed, days[1].Closed));
        Assert.Equal(("confirmed", early.StartsAt), ((await ReadAsync(guest, early.Id)).Status, (await ReadAsync(guest, early.Id)).StartsAt));
        Assert.Equal([early.Code], Codes(await staff.GetAsync($"calendar?from=2027-01-20&pitchId={pitch}")));
    }

    [Fact]
    public async Task The_overview_adds_up()
    {
        await using var fresh = await TestApp.StartAsync(_ => { });
        var bench = new OverviewBench(fresh);
        await bench.CheckAsync();
    }

    /// <summary>The overview covers every pitch, so it gets a database of its own.</summary>
    private sealed class OverviewBench(TestApp app) : PitchTest(app)
    {
        public async Task CheckAsync()
        {
            // Open ten hours a day; 08:00 to 18:00 has one evening slot, 17:00.
            var (busy, idle) = (await PitchAsync("08:00", "18:00"), await PitchAsync("08:00", "18:00"));
            var (staff, guest) = (await App.StaffAsync(), await App.GuestAsync());
            async Task<ApiResponse> BookAsync(DateTimeOffset start, int slots, bool paid) =>
                await staff.PostAsync("pitch-bookings", ManualBody(busy, start, slots, paid));

            var morning = await BookAsync(Ten, 3, paid: true);
            morning.Expect(201);
            var missed = await BookAsync(Ten.AddHours(4), 1, paid: false);
            var cancelled = await ConfirmAsync(guest, busy, Ten.AddHours(6));
            (await CancelAsync(guest, cancelled.Id)).Expect(200);
            (await CancelAsync(guest, (await HoldAsync(guest, idle, Ten)).Id)).Expect(200);
            (await staff.PostAsync("pitch-blocks", BlockBody(idle, Local("2027-01-20 08:00"), Local("2027-01-20 18:00")))).Expect(201);
            App.Clock.SetUtcNow(Ten.AddHours(4).AddMinutes(20));
            staff = await App.StaffAsync();
            (await staff.PostAsync($"pitch-bookings/{missed.Text("id")}/no-show", new { version = missed.Number("version") })).Expect(200);

            var overview = await staff.GetAsync("pitches/overview?days=7");

            overview.Expect(200);
            Assert.Equal(("2027-01-14", "2027-01-20"), (overview.Text("from"), overview.Text("to")));
            Assert.Equal((2L, 3 * OffPeakTotal, 1L, 1L), (overview.Number("totals.bookings"), overview.Number("totals.revenueMinor"),
                overview.Number("totals.cancelled"), overview.Number("totals.noShow")));
            // Four hours booked of 70 on one pitch and 60 on the other, which was blocked for a day.
            Assert.Equal(3, overview.Number("totals.occupancyPercent"));
            var perPitch = overview.At("byPitch").EnumerateArray().ToDictionary(row => row.At("pitchId").GetGuid(), row => row.At("occupancyPercent").GetInt32());
            Assert.Equal((6, 0), (perPitch[busy], perPitch[idle]));
            Assert.Equal((7, 24), (overview.At("byDay").GetArrayLength(), overview.At("byHour").GetArrayLength()));
            Assert.Equal((2, 3 * OffPeakTotal), (overview.At("byDay")[6].At("bookings").GetInt32(), overview.At("byDay")[6].At("revenueMinor").GetInt64()));
            Assert.Equal([10, 11, 12, 14], overview.At("byHour").EnumerateArray().Where(row => row.At("bookings").GetInt32() > 0).Select(row => row.At("hour").GetInt32()));

            // The three hours of the morning are over and were taken for played; staff know better. Only that number moves.
            await App.ExpireAsync();
            var played = await staff.GetAsync($"pitch-bookings/{morning.Text("id")}");
            Assert.Equal("completed", played.Text("status"));
            (await staff.PostAsync($"pitch-bookings/{morning.Text("id")}/no-show", new { version = played.Number("version") })).Expect(200);
            var corrected = await staff.GetAsync("pitches/overview?days=7");
            Assert.Equal(overview.Body.Replace("\"noShow\":1", "\"noShow\":2"), corrected.Body);
            Assert.Equal(2, corrected.Number("totals.noShow"));
        }
    }
}
