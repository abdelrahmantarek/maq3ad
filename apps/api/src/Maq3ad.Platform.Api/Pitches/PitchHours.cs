using System.Globalization;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>Opening hours of one weekday (0 = Sunday). <c>Closes</c> may be "24:00" or run past midnight ("02:00").</summary>
public sealed record OpeningHours(int Weekday, string Opens, string Closes);

/// <summary>When the peak price applies. A rule may run past midnight and then belongs to the weekday it starts on.</summary>
public sealed record PeakRule(int[] Weekdays, string From, string To);

/// <summary>One bookable slot as real instants plus the wall-clock time people read.</summary>
public sealed record SlotTime(DateTimeOffset StartsAt, DateTimeOffset EndsAt, DateOnly LocalDate, string LocalStart, string LocalEnd);

/// <summary>Wall-clock times as minutes since midnight, and their conversion to instants.</summary>
public static class PlaceClock
{
    public const int MinutesPerDay = 24 * 60;

    /// <summary>Reads "HH:mm" as minutes since midnight; "24:00" only where the end of a day makes sense.</summary>
    public static bool TryParse(string? text, bool allowEndOfDay, out int minutes)
    {
        minutes = 0;
        if (text is null || text.Length != 5 || text[2] != ':'
            || !char.IsAsciiDigit(text[0]) || !char.IsAsciiDigit(text[1])
            || !char.IsAsciiDigit(text[3]) || !char.IsAsciiDigit(text[4]))
        {
            return false;
        }

        var hour = ((text[0] - '0') * 10) + (text[1] - '0');
        var minute = ((text[3] - '0') * 10) + (text[4] - '0');
        if (minute > 59 || hour > 24 || (hour == 24 && (minute != 0 || !allowEndOfDay)))
        {
            return false;
        }

        minutes = (hour * 60) + minute;
        return true;
    }

    public static int Parse(string text) =>
        TryParse(text, allowEndOfDay: true, out var minutes)
            ? minutes
            : throw new FormatException($"'{text}' is not a wall-clock time.");

    public static string Format(DateTimeOffset local) => local.ToString("HH:mm", CultureInfo.InvariantCulture);

    /// <summary>
    /// The instant at which the place's clocks show a time. The date and the time are converted together, so a
    /// day of 23 or 25 hours is right by itself. A time that is skipped in spring moves on to the instant the
    /// clocks jumped to; a time that happens twice in autumn means its first occurrence.
    /// </summary>
    public static DateTimeOffset ToInstant(DateOnly date, int minutes, TimeZoneInfo zone)
    {
        var local = date.ToDateTime(TimeOnly.MinValue, DateTimeKind.Unspecified).AddMinutes(minutes);
        var offset = zone.IsAmbiguousTime(local) ? zone.GetAmbiguousTimeOffsets(local).Max() : zone.GetUtcOffset(local);
        return new DateTimeOffset(local, offset).ToUniversalTime();
    }

    public static DateTimeOffset ToLocal(DateTimeOffset instant, TimeZoneInfo zone) => TimeZoneInfo.ConvertTime(instant, zone);

    public static DateOnly LocalDate(DateTimeOffset instant, TimeZoneInfo zone) => DateOnly.FromDateTime(ToLocal(instant, zone).DateTime);

    /// <summary>First instant of a local day.</summary>
    public static DateTimeOffset StartOfDay(DateOnly date, TimeZoneInfo zone) => ToInstant(date, 0, zone);
}

/// <summary>Turns weekly opening hours into the slots that really exist on a day.</summary>
public static class PitchHours
{
    /// <summary>
    /// The slots that start on a local calendar date. They are cut from the opening instant onwards in real time,
    /// so on daylight-saving changes a slot is neither invented nor lost. Hours after midnight belong to the date
    /// they fall on, not to the evening that opened them.
    /// </summary>
    public static IReadOnlyList<SlotTime> SlotsOn(DateOnly date, IReadOnlyList<OpeningHours> hours, int slotMinutes, TimeZoneInfo zone)
    {
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(slotMinutes);

        var slots = new List<SlotTime>();
        for (var opened = date.AddDays(-1); opened <= date; opened = opened.AddDays(1))
        {
            if (WindowOf(opened, hours, zone) is not { } window)
            {
                continue;
            }

            var length = TimeSpan.FromMinutes(slotMinutes);
            for (var start = window.Opens; start + length <= window.Closes; start += length)
            {
                var localStart = PlaceClock.ToLocal(start, zone);
                if (DateOnly.FromDateTime(localStart.DateTime) == date)
                {
                    slots.Add(new SlotTime(start, start + length, date,
                        PlaceClock.Format(localStart), PlaceClock.Format(PlaceClock.ToLocal(start + length, zone))));
                }
            }
        }

        return slots;
    }

    /// <summary>The opening window that starts on a date, as instants; null on a closed day.</summary>
    public static (DateTimeOffset Opens, DateTimeOffset Closes)? WindowOf(DateOnly date, IReadOnlyList<OpeningHours> hours, TimeZoneInfo zone)
    {
        if (ForWeekday(hours, (int)date.DayOfWeek) is not { } day)
        {
            return null;
        }

        var (opens, closes) = Span(day);
        return (PlaceClock.ToInstant(date, opens, zone), PlaceClock.ToInstant(date, closes, zone));
    }

    public static OpeningHours? ForWeekday(IReadOnlyList<OpeningHours> hours, int weekday) =>
        hours.FirstOrDefault(h => h.Weekday == weekday);

    /// <summary>Why a weekly timetable cannot be used, or null when it can. The code goes to the client as is.</summary>
    public static string? Problem(IReadOnlyList<OpeningHours> hours)
    {
        if (hours.Any(h => h is null || h.Weekday is < 0 or > 6))
        {
            return "invalid_weekday";
        }

        if (hours.Select(h => h.Weekday).Distinct().Count() != hours.Count)
        {
            return "duplicate_weekday";
        }

        foreach (var day in hours)
        {
            if (!PlaceClock.TryParse(day.Opens, allowEndOfDay: false, out var opens)
                || !PlaceClock.TryParse(day.Closes, allowEndOfDay: true, out var closes)
                || opens == closes)
            {
                return "invalid_time";
            }

            var spill = Span(day).Closes - PlaceClock.MinutesPerDay;
            if (spill > 0
                && ForWeekday(hours, (day.Weekday + 1) % 7) is { } next
                && PlaceClock.TryParse(next.Opens, allowEndOfDay: false, out var nextOpens)
                && nextOpens < spill)
            {
                return "overlapping_hours";
            }
        }

        return null;
    }

    /// <summary>Minutes from the start of the opening date; the end passes 1440 when the evening runs past midnight.</summary>
    private static (int Opens, int Closes) Span(OpeningHours day)
    {
        var opens = PlaceClock.Parse(day.Opens);
        var closes = PlaceClock.Parse(day.Closes);
        return (opens, closes <= opens ? closes + PlaceClock.MinutesPerDay : closes);
    }
}
