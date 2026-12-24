using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Pitches;

namespace Maq3ad.Platform.Api.Tests.Pitches;

public sealed class PitchRulesTests
{
    private static readonly TimeZoneInfo Cairo = TimeZoneInfo.FindSystemTimeZoneById("Africa/Cairo");

    // Wednesday 20 January 2027, 10:15 in Cairo.
    private static readonly DateTimeOffset Now = DateTimeOffset.Parse("2027-01-20T08:15:00Z");

    private static readonly PeakRule[] EveningsAndWeekends =
        [new([0, 1, 2, 3, 4], "17:00", "24:00"), new([5, 6], "00:00", "24:00")];

    private static PitchTerms Terms(string opens = "08:00", string closes = "24:00", PeakRule[]? peak = null) => new(
        Cairo,
        [.. Enumerable.Range(0, 7).Select(day => new OpeningHours(day, opens, closes))],
        peak ?? EveningsAndWeekends,
        SlotMinutes: 60, MaxSlots: 4, PriceMinor: 30_000, PeakPriceMinor: 45_000, FeeRatePercent: 5);

    private static DateTimeOffset Local(string date, string time) =>
        PlaceClock.ToInstant(DateOnly.Parse(date), PlaceClock.Parse(time), Cairo);

    private static SlotRequest Request(string date, string time, int slots = 1, PitchTerms? terms = null) =>
        PitchRules.Request(Local(date, time), slots, terms ?? Terms(), Now, bookAheadDays: 14);

    [Theory]
    [InlineData(30_000, 1_500)]
    [InlineData(45_000, 2_250)]
    [InlineData(0, 0)]
    [InlineData(9, 0)]      // 0.45
    [InlineData(10, 1)]     // 0.50 goes up
    [InlineData(29, 1)]     // 1.45
    [InlineData(30, 2)]     // 1.50 goes up
    public void Fee_is_rounded_per_slot_and_the_total_adds_up(long price, long fee) =>
        Assert.Equal(new SlotPrice(price, fee, price + fee), PitchRules.PriceOf(price, 5));

    [Theory]
    [InlineData("2027-01-20", "16:00", false)]  // Wednesday
    [InlineData("2027-01-20", "17:00", true)]
    [InlineData("2027-01-22", "08:00", true)]   // Friday
    [InlineData("2027-01-23", "08:00", true)]   // Saturday
    [InlineData("2027-01-24", "08:00", false)]  // Sunday
    public void Peak_follows_the_weekday_and_hour_of_the_place(string date, string time, bool peak) =>
        Assert.Equal(peak, PitchRules.IsPeak(Local(date, time), Terms()));

    [Fact]
    public void A_peak_rule_past_midnight_covers_the_small_hours_of_the_next_date()
    {
        var terms = Terms("18:00", "04:00", [new([4], "20:00", "02:00")]);

        Assert.True(PitchRules.IsPeak(Local("2027-01-21", "23:00"), terms));
        Assert.True(PitchRules.IsPeak(Local("2027-01-22", "01:00"), terms));
        Assert.False(PitchRules.IsPeak(Local("2027-01-22", "02:00"), terms));
        Assert.False(PitchRules.IsPeak(Local("2027-01-21", "01:00"), terms));
        Assert.False(PitchRules.IsPeak(Local("2027-01-22", "20:00"), terms));
    }

    [Fact]
    public void Both_occurrences_of_the_repeated_hour_are_priced_by_the_clock_on_the_wall()
    {
        var slots = PitchRules.SlotsOn(new DateOnly(2027, 10, 28), Terms());

        Assert.Equal(17, slots.Count);
        Assert.All(slots.Where(s => s.Time.LocalStart == "23:00"), s => Assert.True(s.Peak));
        Assert.Equal(2, slots.Count(s => s.Time.LocalStart == "23:00"));
        Assert.Equal((9 * 31_500) + (8 * 47_250), slots.Sum(s => s.Price.TotalMinor));
    }

    [Theory]
    [InlineData(new int[0], "10:00", "12:00", "invalid_weekday")]
    [InlineData(new[] { 7 }, "10:00", "12:00", "invalid_weekday")]
    [InlineData(new[] { 1, 1 }, "10:00", "12:00", "invalid_weekday")]
    [InlineData(new[] { 1 }, "10:00", "10:00", "invalid_time")]
    [InlineData(new[] { 1 }, "24:00", "02:00", "invalid_time")]
    [InlineData(new[] { 1 }, "17:00", "24:00", null)]
    public void Checks_peak_rules(int[] weekdays, string from, string to, string? problem) =>
        Assert.Equal(problem, PitchRules.PeakProblem([new PeakRule(weekdays, from, to)]));

    [Fact]
    public void Consecutive_slots_mix_tariffs()
    {
        var request = Request("2027-01-20", "16:00", 3);

        Assert.Null(request.Problem);
        Assert.Equal(["16:00", "17:00", "18:00"], request.Slots.Select(s => s.Time.LocalStart));
        Assert.Equal([false, true, true], request.Slots.Select(s => s.Peak));
        Assert.Equal(31_500 + 47_250 + 47_250, request.Slots.Sum(s => s.Price.TotalMinor));
    }

    [Theory]
    [InlineData("2027-01-20", "18:00", 5, StartProblem.TooManySlots)]
    [InlineData("2027-01-20", "10:00", 1, StartProblem.InPast)]
    [InlineData("2027-01-19", "18:00", 1, StartProblem.InPast)]
    [InlineData("2027-02-04", "18:00", 1, StartProblem.TooFarAhead)]
    [InlineData("2027-01-20", "18:30", 1, StartProblem.NotASlotStart)]
    [InlineData("2027-01-21", "07:00", 1, StartProblem.OutsideOpeningHours)]
    [InlineData("2027-01-20", "23:00", 2, StartProblem.OutsideOpeningHours)]
    public void Refuses_a_request_for_one_clear_reason(string date, string time, int slots, StartProblem problem) =>
        Assert.Equal(problem, Request(date, time, slots).Problem);

    [Fact]
    public void The_last_bookable_day_is_bookable() =>
        Assert.Null(Request("2027-02-03", "18:00").Problem);

    [Fact]
    public void A_slot_that_starts_this_very_moment_has_started()
    {
        var start = Local("2027-01-20", "11:00");

        Assert.Equal(StartProblem.InPast, PitchRules.Request(start, 1, Terms(), start, 14).Problem);
        Assert.Null(PitchRules.Request(start, 1, Terms(), start.AddSeconds(-1), 14).Problem);
    }

    [Fact]
    public void A_booking_can_run_past_midnight_when_the_pitch_does()
    {
        var late = Request("2027-01-20", "23:00", 3, Terms("18:00", "02:00"));
        var tooLate = Request("2027-01-20", "23:00", 4, Terms("18:00", "02:00"));

        Assert.Null(late.Problem);
        Assert.Equal(["23:00", "00:00", "01:00"], late.Slots.Select(s => s.Time.LocalStart));
        Assert.Equal(StartProblem.OutsideOpeningHours, tooLate.Problem);
    }

    [Fact]
    public void Both_hours_of_the_repeated_hour_can_be_booked_together()
    {
        var start = DateTimeOffset.Parse("2027-10-28T20:00:00Z");
        var request = PitchRules.Request(start, 2, Terms(), start.AddDays(-1), 14);

        Assert.Null(request.Problem);
        Assert.Equal(["23:00", "23:00"], request.Slots.Select(s => s.Time.LocalStart));
        Assert.Equal(start.AddHours(2), request.Slots[^1].Time.EndsAt);
    }

    [Fact]
    public void State_machine_allows_the_documented_steps_and_nothing_else()
    {
        (string From, string To)[] allowed =
        [
            ("held", "pendingPayment"), ("held", "expired"), ("held", "cancelled"),
            ("pendingPayment", "confirmed"), ("pendingPayment", "expired"), ("pendingPayment", "cancelled"),
            ("confirmed", "cancelled"), ("confirmed", "completed"), ("confirmed", "noShow"),
            ("completed", "completed"), ("completed", "noShow"),
        ];

        foreach (var from in PitchBookingStatus.All)
        {
            foreach (var to in PitchBookingStatus.All)
            {
                Assert.Equal(allowed.Contains((from, to)), PitchRules.CanTransition(from, to));
            }
        }

        Assert.False(PitchRules.CanTransition("unknown", "confirmed"));
    }

    [Fact]
    public void Cancel_deadline_is_counted_in_real_hours_across_a_clock_change()
    {
        // 02:00 summer time on 30 April is five real hours after 20:00 the evening before.
        var start = Local("2027-04-30", "02:00");

        Assert.Equal(DateTimeOffset.Parse("2027-04-29T23:00:00Z"), start);
        Assert.Equal("19:00", PlaceClock.Format(ZonedTime.ToLocal(PitchRules.CancelDeadline(start, 6), Cairo).Time));
    }

    [Theory]
    [InlineData("held", 100, false, true)]
    [InlineData("pendingPayment", 100, false, true)]
    [InlineData("confirmed", 0, false, true)]
    [InlineData("confirmed", 1, false, false)]
    [InlineData("confirmed", 1, true, true)]
    [InlineData("completed", -100, true, false)]
    [InlineData("cancelled", -100, false, false)]
    [InlineData("expired", -100, false, false)]
    public void Customers_cancel_until_the_deadline_or_while_a_change_waits_for_them(
        string status, int secondsAfterDeadline, bool awaitsAnswer, bool allowed) =>
        Assert.Equal(allowed, PitchRules.CustomerCanCancel(status, Now.AddSeconds(secondsAfterDeadline), Now, awaitsAnswer));

    [Theory]
    [InlineData(true, "confirmed", 1, true)]
    [InlineData(true, "confirmed", 0, false)]
    [InlineData(true, "confirmed", -1, false)]
    [InlineData(false, "confirmed", 1, false)]
    [InlineData(true, "cancelled", 1, false)]
    [InlineData(true, "completed", -3600, false)]
    public void A_change_waits_for_an_answer_until_the_booking_starts(bool needsAnswer, string status, int secondsToStart, bool waits) =>
        Assert.Equal(waits, PitchRules.AwaitsAnswer(needsAnswer, status, Now.AddSeconds(secondsToStart), Now));

    [Fact]
    public void Rescheduling_ends_when_the_booking_starts_even_if_a_change_is_unanswered()
    {
        Assert.True(PitchRules.CustomerCanReschedule("confirmed", Now, Now.AddMinutes(1), Now.AddHours(-5), awaitsAnswer: true));
        Assert.False(PitchRules.CustomerCanReschedule("confirmed", Now, Now, Now.AddHours(-6), awaitsAnswer: true));
        Assert.False(PitchRules.CustomerCanReschedule("held", Now, Now.AddDays(1), Now.AddHours(18), awaitsAnswer: false));
    }

    [Theory]
    [InlineData("confirmed", false, -1, false)]
    [InlineData("confirmed", false, 0, true)]
    [InlineData("confirmed", false, 59, true)]
    [InlineData("completed", false, 60, true)]
    [InlineData("completed", false, 60 + (24 * 60) - 1, true)]
    [InlineData("completed", false, 60 + (24 * 60), false)]
    [InlineData("completed", true, 30, false)]
    [InlineData("completed", true, 61, false)]
    [InlineData("noShow", true, 61, false)]
    [InlineData("held", false, 30, false)]
    [InlineData("pendingPayment", false, 30, false)]
    [InlineData("cancelled", false, 30, false)]
    [InlineData("expired", false, 30, false)]
    public void Attendance_is_open_from_the_start_until_a_day_after_the_end(string status, bool decided, int minutesIn, bool open)
    {
        var end = Now.AddHours(1);

        var until = PitchRules.AttendanceOpenUntil(status, decided, Now.AddMinutes(minutesIn), Now, end, 24);

        Assert.Equal(open ? end.AddHours(24) : null, until);
    }

    [Theory]
    [InlineData(0, 0, 0)]
    [InlineData(60, 0, 0)]
    [InlineData(60, 960, 6)]
    [InlineData(120, 960, 13)]
    [InlineData(2000, 960, 100)]
    public void Occupancy_is_booked_time_over_open_time(double booked, double open, int percent) =>
        Assert.Equal(percent, PitchRules.OccupancyPercent(booked, open));
}
