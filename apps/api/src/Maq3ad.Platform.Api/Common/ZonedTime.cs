using System.Collections.Concurrent;

namespace Maq3ad.Platform.Api.Common;

/// <summary>
/// Conversions between instants and the wall clock of a place. A local date and a local time are
/// always converted together: on a daylight-saving change "midnight plus nine hours" is not 09:00,
/// and some places (Cairo among them) skip midnight itself.
/// </summary>
public static class ZonedTime
{
    private static readonly ConcurrentDictionary<string, TimeZoneInfo> Zones = new();

    /// <summary>The zone with this IANA id, e.g. <c>Africa/Cairo</c>.</summary>
    public static TimeZoneInfo Zone(string id) => Zones.GetOrAdd(id, TimeZoneInfo.FindSystemTimeZoneById);

    /// <summary>
    /// The instant of a local date and time, in UTC. A time the clocks skip becomes the first
    /// instant after the gap; a time that happens twice becomes its first occurrence.
    /// </summary>
    public static DateTimeOffset ToUtc(DateOnly date, TimeOnly time, TimeZoneInfo zone)
    {
        var local = date.ToDateTime(time, DateTimeKind.Unspecified);
        if (zone.IsInvalidTime(local))
        {
            return EndOfGap(local, zone);
        }

        var offset = zone.IsAmbiguousTime(local)
            ? zone.GetAmbiguousTimeOffsets(local).Max()
            : zone.GetUtcOffset(local);
        return new DateTimeOffset(local, offset).ToUniversalTime();
    }

    /// <summary>True when the clocks jump over this local time, so that it never happens.</summary>
    public static bool IsSkipped(DateOnly date, TimeOnly time, TimeZoneInfo zone) =>
        zone.IsInvalidTime(date.ToDateTime(time, DateTimeKind.Unspecified));

    /// <summary>True when the clocks go back over this local time, so that it happens twice.</summary>
    public static bool IsRepeated(DateOnly date, TimeOnly time, TimeZoneInfo zone) =>
        zone.IsAmbiguousTime(date.ToDateTime(time, DateTimeKind.Unspecified));

    public static (DateOnly Date, TimeOnly Time) ToLocal(DateTimeOffset instant, TimeZoneInfo zone)
    {
        var local = TimeZoneInfo.ConvertTime(instant, zone).DateTime;
        return (DateOnly.FromDateTime(local), TimeOnly.FromDateTime(local));
    }

    public static DateOnly LocalDate(DateTimeOffset instant, TimeZoneInfo zone) => ToLocal(instant, zone).Date;

    /// <summary>The first instant of a local day (01:00 on a day whose midnight is skipped).</summary>
    public static DateTimeOffset StartOfDay(DateOnly date, TimeZoneInfo zone) => ToUtc(date, TimeOnly.MinValue, zone);

    /// <summary>The first instant after a local day; the length of a day is 23, 24 or 25 hours.</summary>
    public static DateTimeOffset EndOfDay(DateOnly date, TimeZoneInfo zone) => StartOfDay(date.AddDays(1), zone);

    private static DateTimeOffset EndOfGap(DateTime skipped, TimeZoneInfo zone)
    {
        var probe = new DateTime(skipped.Year, skipped.Month, skipped.Day, skipped.Hour, skipped.Minute, 0, DateTimeKind.Unspecified);
        while (zone.IsInvalidTime(probe))
        {
            probe = probe.AddMinutes(1);
        }

        return new DateTimeOffset(probe, zone.GetUtcOffset(probe)).ToUniversalTime();
    }
}
