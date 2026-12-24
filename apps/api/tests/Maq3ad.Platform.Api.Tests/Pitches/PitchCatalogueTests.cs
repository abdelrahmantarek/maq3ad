using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Pitches;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Tests.Pitches;

public sealed class PitchCatalogueTests(TestApp app) : PitchTest(app), IClassFixture<TestApp>
{
    private async Task<Availability> AvailabilityAsync(Guid pitchId, string from, int days = 1, TestClient? caller = null) =>
        (await (caller ?? App.Visitor()).GetAsync($"pitches/{pitchId}/availability?from={from}&days={days}")).Read<Availability>();

    private Task<string> SlugOf(Guid pitchId) =>
        App.DbAsync(db => db.Pitches.Where(row => row.Id == pitchId).Select(row => row.Slug).SingleAsync());

    [Fact]
    public async Task AP1_every_price_comes_with_its_total()
    {
        var pitch = await PitchAsync(name: "Priced Pitch");

        var summary = (await App.Visitor().GetAsync("pitches?q=priced")).Read<Paged<PitchSummary>>().Items.Single();
        var slots = (await AvailabilityAsync(pitch, "2027-01-20")).Days.Single().Slots;

        Assert.Equal(new SlotPrice(30_000, 1_500, OffPeakTotal), summary.OffPeak);
        Assert.Equal(new SlotPrice(45_000, 2_250, PeakTotal), summary.Peak);
        Assert.Equal(OffPeakTotal, summary.FromTotalMinor);
        Assert.Equal(5, summary.FeeRatePercent);
        Assert.Equal("SAR", summary.Currency);
        Assert.Equal((false, OffPeakTotal), slots.Where(slot => slot.LocalStart == "16:00").Select(slot => (slot.Peak, slot.TotalMinor)).Single());
        Assert.Equal((true, PeakTotal), slots.Where(slot => slot.LocalStart == "17:00").Select(slot => (slot.Peak, slot.TotalMinor)).Single());
        Assert.All(slots, slot => Assert.Equal(slot.PriceMinor + slot.FeeMinor, slot.TotalMinor));
    }

    [Fact]
    public async Task The_list_can_be_narrowed_down()
    {
        var tennis = await PitchAsync(sport: "tennis", name: "Rooftop Court", nameAr: "ملعب الأُفُق", indoor: true);
        var areaId = await App.DbAsync(db => db.Pitches.Where(row => row.Id == tennis).Select(row => row.Facility!.AreaId).SingleAsync());

        foreach (var query in new[] { "sport=tennis", $"areaId={areaId}", "indoor=true", "q=rooftop", "q=ملعب الافق", "q=court rooftop" })
        {
            var found = (await App.Visitor().GetAsync($"pitches?{query}")).Read<Paged<PitchSummary>>();
            Assert.Equal([tennis], found.Items.Select(item => item.Id));
            Assert.Equal(1, found.Total);
        }

        Assert.Empty((await App.Visitor().GetAsync("pitches?q=description")).Read<Paged<PitchSummary>>().Items);
        (await App.Visitor().GetAsync("pitches?sport=chess")).ExpectInvalid("sport", "invalid");
    }

    [Fact]
    public async Task The_detail_explains_the_rules_before_anything_is_booked()
    {
        var response = await App.Visitor().GetAsync($"pitches/{await SlugOf(await PitchAsync())}");

        response.Expect(200);
        Assert.Equal(7, response.At("openingHours").GetArrayLength());
        Assert.Equal("24:00", response.At("openingHours")[0].At("closes").GetString());
        Assert.Equal(2, response.At("peakRules").GetArrayLength());
        Assert.Equal((60L, 4L), (response.Number("slotMinutes"), response.Number("maxSlots")));
        Assert.Equal((10L, 5L), (response.Number("policy.holdMinutes"), response.Number("policy.paymentMinutes")));
        Assert.Equal((6L, 14L), (response.Number("policy.cancelUntilHoursBefore"), response.Number("policy.bookAheadDays")));
        Assert.Equal(OffPeakTotal, response.Number("offPeak.totalMinor"));
        Assert.True(response.Json.TryGetProperty("serverTime", out _));
    }

    [Fact]
    public async Task A_pitch_that_is_off_sale_is_not_shown()
    {
        var pitch = await PitchAsync(active: false, name: "Closed Pitch");

        (await App.Visitor().GetAsync($"pitches/{await SlugOf(pitch)}")).ExpectProblem(404, "not_found");
        (await App.Visitor().GetAsync($"pitches/{pitch}/availability")).ExpectProblem(404, "not_found");
        (await App.Visitor().GetAsync("pitches/no-such-pitch")).ExpectProblem(404, "not_found");
        Assert.Empty((await App.Visitor().GetAsync("pitches?q=closed")).Read<Paged<PitchSummary>>().Items);
        (await (await App.GuestAsync()).PostAsync("pitch-bookings", HoldBody(pitch, Local("2027-01-20 10:00")))).ExpectProblem(409, "pitch_inactive");
    }

    [Fact]
    public async Task AP4_availability_says_what_is_taken_but_never_by_whom()
    {
        var pitch = await PitchAsync();
        var (mine, other) = (await App.GuestAsync(), await App.GuestAsync());
        var staff = await App.StaffAsync();
        var theirs = await ConfirmAsync(other, pitch, Local("2027-01-20 10:00"), 2, note: "Secret plan");
        await HoldAsync(mine, pitch, Local("2027-01-20 13:00"));
        (await staff.PostAsync("pitch-blocks", BlockBody(pitch, Local("2027-01-20 15:00"), Local("2027-01-20 16:30")))).Expect(201);

        var seen = await mine.GetAsync($"pitches/{pitch}/availability?from=2027-01-20&days=1");
        var slots = seen.Read<Availability>().Days.Single().Slots.ToDictionary(slot => slot.LocalStart, slot => slot.Status);
        var visitor = (await AvailabilityAsync(pitch, "2027-01-20")).Days.Single().Slots.ToDictionary(slot => slot.LocalStart, slot => slot.Status);

        Assert.Equal(["free", "taken", "taken", "free"], new[] { "09:00", "10:00", "11:00", "12:00" }.Select(time => slots[time]));
        Assert.Equal(["mine", "free", "blocked", "blocked", "free"], new[] { "13:00", "14:00", "15:00", "16:00", "17:00" }.Select(time => slots[time]));
        Assert.Equal("taken", visitor["13:00"]);
        foreach (var secret in new[] { theirs.Code, theirs.Id.ToString(), other.UserId.ToString(), "Test Player", "7700900111", "Secret plan", "New turf" })
        {
            Assert.DoesNotContain(secret, seen.Body, StringComparison.OrdinalIgnoreCase);
        }
    }

    [Fact]
    public async Task Slots_that_have_started_are_past_and_days_beyond_the_window_are_not_on_sale()
    {
        var pitch = await PitchAsync();
        App.Clock.SetUtcNow(Local("2027-01-19 12:00").AddMinutes(1));

        var today = (await AvailabilityAsync(pitch, "2027-01-19")).Days.Single().Slots.ToDictionary(slot => slot.LocalStart, slot => slot.Status);
        var edge = (await AvailabilityAsync(pitch, "2027-02-02", 2)).Days;

        Assert.Equal(("past", "free"), (today["12:00"], today["13:00"]));
        Assert.All(edge[0].Slots, slot => Assert.Equal("free", slot.Status));
        Assert.All(edge[1].Slots, slot => Assert.Equal("blocked", slot.Status));
    }

    [Fact]
    public async Task Without_a_date_the_week_starts_today_in_the_time_zone_of_the_pitch()
    {
        var pitch = await PitchAsync();
        // 23:30 UTC is already tomorrow in Riyadh.
        App.Clock.SetUtcNow(DateTimeOffset.Parse("2027-01-19T23:30:00Z"));

        var week = (await App.Visitor().GetAsync($"pitches/{pitch}/availability")).Read<Availability>();

        Assert.Equal("Asia/Riyadh", week.TimeZone);
        Assert.Equal(7, week.Days.Count);
        Assert.Equal((new DateOnly(2027, 1, 20), 3), (week.Days[0].Date, week.Days[0].Weekday));
    }

    [Theory]
    [InlineData("days=0", "days")]
    [InlineData("days=15", "days")]
    [InlineData("from=1999-01-01", "from")]
    [InlineData("from=tomorrow", "from")]
    public async Task Availability_checks_what_it_is_asked(string query, string field) =>
        (await App.Visitor().GetAsync($"pitches/{await PitchAsync()}/availability?{query}")).ExpectInvalid(field);

    [Fact]
    public async Task On_the_day_the_clocks_go_forward_the_skipped_hour_is_not_sold()
    {
        // Riyadh never changes its clocks. Cairo does: Friday 30 April 2027 has no 00:00 to 01:00 there.
        var pitch = await PitchAsync("20:00", "03:00", timeZone: "Africa/Cairo");
        App.Clock.SetUtcNow(DateTimeOffset.Parse("2027-04-28T10:00:00Z"));

        var days = (await AvailabilityAsync(pitch, "2027-04-29", 2)).Days;

        Assert.Equal(["00:00", "01:00", "02:00", "20:00", "21:00", "22:00", "23:00"], days[0].Slots.Select(slot => slot.LocalStart));
        Assert.Equal(["01:00", "02:00", "20:00", "21:00", "22:00", "23:00"], days[1].Slots.Select(slot => slot.LocalStart));
        Assert.Equal(DateTimeOffset.Parse("2027-04-29T22:00:00Z"), days[1].Slots[0].StartsAt);
        Assert.All(days.SelectMany(day => day.Slots), slot => Assert.Equal(TimeSpan.FromHours(1), slot.EndsAt - slot.StartsAt));

        // 23:00 to 02:00 is two hours of play that night, across midnight and the change.
        var guest = await App.GuestAsync();
        var held = await HoldAsync(guest, pitch, DateTimeOffset.Parse("2027-04-29T21:00:00Z"), 2);
        Assert.Equal(["23:00", "01:00"], held.Lines.Select(line => line.LocalStart));
        Assert.Equal(DateTimeOffset.Parse("2027-04-29T23:00:00Z"), held.EndsAt);
    }

    [Fact]
    public async Task On_the_day_the_clocks_go_back_the_repeated_hour_is_two_slots()
    {
        // Thursday 28 October 2027 has 23:00 twice in Cairo.
        var pitch = await PitchAsync("20:00", "02:00", timeZone: "Africa/Cairo");
        App.Clock.SetUtcNow(DateTimeOffset.Parse("2027-10-27T09:00:00Z"));
        var opens = DateTimeOffset.Parse("2027-10-28T17:00:00Z");

        var evening = (await AvailabilityAsync(pitch, "2027-10-28")).Days.Single().Slots.Where(slot => slot.StartsAt >= opens).ToList();

        Assert.Equal(["20:00", "21:00", "22:00", "23:00", "23:00"], evening.Select(slot => slot.LocalStart));
        Assert.Equal(evening[3].EndsAt, evening[4].StartsAt);

        var (first, second) = (await App.GuestAsync(), await App.GuestAsync());
        Assert.Equal("23:00", (await HoldAsync(first, pitch, evening[3].StartsAt)).Lines.Single().LocalStart);
        Assert.Equal("23:00", (await HoldAsync(second, pitch, evening[4].StartsAt)).Lines.Single().LocalStart);
    }
}
