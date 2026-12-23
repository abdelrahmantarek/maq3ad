using Maq3ad.Platform.Api.Pitches;

namespace Maq3ad.Platform.Api.Tests.Pitches;

public sealed class PitchHoursTests
{
    private static readonly TimeZoneInfo Cairo = TimeZoneInfo.FindSystemTimeZoneById("Africa/Cairo");

    // 2027: clocks jump from 00:00 to 01:00 on Friday 30 April, and fall back from 24:00 to 23:00 on Thursday 28 October.
    private static readonly DateOnly SpringThursday = new(2027, 4, 29);
    private static readonly DateOnly SpringFriday = new(2027, 4, 30);
    private static readonly DateOnly AutumnThursday = new(2027, 10, 28);
    private static readonly DateOnly AutumnFriday = new(2027, 10, 29);

    private static OpeningHours[] Daily(string opens, string closes) =>
        [.. Enumerable.Range(0, 7).Select(day => new OpeningHours(day, opens, closes))];

    private static string[] Starts(DateOnly date, OpeningHours[] hours, int minutes = 60) =>
        [.. PitchHours.SlotsOn(date, hours, minutes, Cairo).Select(s => s.LocalStart)];

    [Theory]
    [InlineData("00:00", 0)]
    [InlineData("08:30", 510)]
    [InlineData("23:59", 1439)]
    [InlineData("24:00", 1440)]
    public void Reads_wall_clock_times(string text, int minutes)
    {
        Assert.True(PlaceClock.TryParse(text, allowEndOfDay: true, out var parsed));
        Assert.Equal(minutes, parsed);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("8:00")]
    [InlineData("24:01")]
    [InlineData("25:00")]
    [InlineData("10:60")]
    [InlineData("10-00")]
    [InlineData("١٠:٠٠")]
    public void Refuses_other_texts(string? text) =>
        Assert.False(PlaceClock.TryParse(text, allowEndOfDay: true, out _));

    [Fact]
    public void Midnight_at_the_end_of_a_day_is_not_an_opening_time() =>
        Assert.False(PlaceClock.TryParse("24:00", allowEndOfDay: false, out _));

    [Fact]
    public void A_day_that_closes_at_midnight_ends_with_the_slot_before_it()
    {
        var slots = PitchHours.SlotsOn(new DateOnly(2027, 1, 20), Daily("08:00", "24:00"), 60, Cairo);

        Assert.Equal(16, slots.Count);
        Assert.Equal(("08:00", "09:00"), (slots[0].LocalStart, slots[0].LocalEnd));
        Assert.Equal(("23:00", "00:00"), (slots[^1].LocalStart, slots[^1].LocalEnd));
        Assert.Equal(DateTimeOffset.Parse("2027-01-20T06:00:00Z"), slots[0].StartsAt);
        Assert.Equal(DateTimeOffset.Parse("2027-01-20T22:00:00Z"), slots[^1].EndsAt);
        Assert.Equal(TimeSpan.Zero, slots[0].StartsAt.Offset);
    }

    [Fact]
    public void Hours_after_midnight_belong_to_the_date_they_fall_on()
    {
        // Open on Wednesday evening only, until 02:00.
        OpeningHours[] hours = [new(3, "22:00", "02:00")];

        Assert.Equal(["22:00", "23:00"], Starts(new DateOnly(2027, 1, 20), hours));
        Assert.Equal(["00:00", "01:00"], Starts(new DateOnly(2027, 1, 21), hours));
        Assert.Empty(Starts(new DateOnly(2027, 1, 22), hours));
    }

    [Fact]
    public void A_weekday_without_hours_is_closed() =>
        Assert.Empty(Starts(new DateOnly(2027, 1, 22), [.. Daily("08:00", "22:00").Where(h => h.Weekday != 5)]));

    [Fact]
    public void A_remainder_shorter_than_a_slot_is_not_offered() =>
        Assert.Equal(["08:00", "09:30"], Starts(new DateOnly(2027, 1, 20), Daily("08:00", "12:00"), 90));

    [Fact]
    public void Spring_clock_change_skips_the_hour_that_does_not_exist()
    {
        var hours = Daily("20:00", "03:00");

        Assert.Equal(["20:00", "21:00", "22:00", "23:00"], Starts(SpringThursday, hours)[^4..]);
        // 00:00 never happens on that Friday: the evening goes from 23:59 straight to 01:00.
        Assert.Equal(["01:00", "02:00", "20:00", "21:00", "22:00", "23:00"], Starts(SpringFriday, hours));

        var last = PitchHours.SlotsOn(SpringThursday, hours, 60, Cairo)[^1];
        var next = PitchHours.SlotsOn(SpringFriday, hours, 60, Cairo)[0];
        Assert.Equal(last.EndsAt, next.StartsAt);
        Assert.Equal(("23:00", "01:00"), (last.LocalStart, last.LocalEnd));
    }

    [Fact]
    public void Spring_clock_change_keeps_a_day_that_closes_at_midnight_whole()
    {
        var slots = PitchHours.SlotsOn(SpringThursday, Daily("08:00", "24:00"), 60, Cairo);

        Assert.Equal(16, slots.Count);
        Assert.Equal(DateTimeOffset.Parse("2027-04-29T22:00:00Z"), slots[^1].EndsAt);
        // The day after is on summer time: 08:00 is an hour earlier in UTC.
        Assert.Equal(DateTimeOffset.Parse("2027-04-30T05:00:00Z"),
            PitchHours.SlotsOn(SpringFriday, Daily("08:00", "24:00"), 60, Cairo)[0].StartsAt);
    }

    [Fact]
    public void Autumn_clock_change_offers_the_repeated_hour_twice()
    {
        var slots = PitchHours.SlotsOn(AutumnThursday, Daily("08:00", "24:00"), 60, Cairo);

        Assert.Equal(17, slots.Count);
        Assert.Equal(["22:00", "23:00", "23:00"], slots.Select(s => s.LocalStart).ToArray()[^3..]);
        Assert.Equal(DateTimeOffset.Parse("2027-10-28T20:00:00Z"), slots[^2].StartsAt);
        Assert.Equal(DateTimeOffset.Parse("2027-10-28T21:00:00Z"), slots[^1].StartsAt);
        Assert.Equal(slots.Count, slots.Select(s => s.StartsAt).Distinct().Count());
        Assert.Equal(DateTimeOffset.Parse("2027-10-29T06:00:00Z"),
            PitchHours.SlotsOn(AutumnFriday, Daily("08:00", "24:00"), 60, Cairo)[0].StartsAt);
    }

    [Fact]
    public void Closing_inside_the_repeated_hour_means_its_first_occurrence()
    {
        var slots = PitchHours.SlotsOn(AutumnThursday, Daily("20:00", "23:00"), 60, Cairo);

        Assert.Equal(["20:00", "21:00", "22:00"], slots.Select(s => s.LocalStart));
        Assert.Equal(DateTimeOffset.Parse("2027-10-28T20:00:00Z"), slots[^1].EndsAt);
    }

    [Theory]
    [InlineData(2027, 4)]
    [InlineData(2027, 10)]
    public void Round_the_clock_opening_has_no_gap_and_no_overlap_across_a_whole_month(int year, int month)
    {
        var first = new DateOnly(year, month, 1);
        var slots = Enumerable.Range(0, DateTime.DaysInMonth(year, month))
            .SelectMany(day => PitchHours.SlotsOn(first.AddDays(day), Daily("00:00", "24:00"), 60, Cairo))
            .ToList();

        Assert.All(slots.Zip(slots.Skip(1)), pair => Assert.Equal(pair.First.EndsAt, pair.Second.StartsAt));
        Assert.Equal(month == 4 ? 719 : 745, slots.Count);
    }

    [Fact]
    public void Accepts_a_timetable_whose_evening_ends_as_the_next_day_opens() =>
        Assert.Null(PitchHours.Problem([new(4, "18:00", "02:00"), new(5, "02:00", "24:00")]));

    [Theory]
    [InlineData(4, "18:00", "03:00", 5, "02:00", "24:00", "overlapping_hours")]
    [InlineData(6, "18:00", "03:00", 0, "02:00", "24:00", "overlapping_hours")]
    [InlineData(4, "18:00", "22:00", 4, "08:00", "12:00", "duplicate_weekday")]
    [InlineData(7, "18:00", "22:00", 4, "08:00", "12:00", "invalid_weekday")]
    [InlineData(3, "18:00", "18:00", 4, "08:00", "12:00", "invalid_time")]
    [InlineData(3, "24:00", "02:00", 4, "08:00", "12:00", "invalid_time")]
    [InlineData(3, "6pm", "22:00", 4, "08:00", "12:00", "invalid_time")]
    public void Refuses_a_timetable_that_cannot_work(
        int dayA, string opensA, string closesA, int dayB, string opensB, string closesB, string problem) =>
        Assert.Equal(problem, PitchHours.Problem([new(dayA, opensA, closesA), new(dayB, opensB, closesB)]));
}
