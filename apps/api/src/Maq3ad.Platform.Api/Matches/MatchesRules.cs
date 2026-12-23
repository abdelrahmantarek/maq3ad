namespace Maq3ad.Platform.Api.Matches;

/// <summary>What a customer can currently do with a match. Always derived, never stored.</summary>
public static class SalesStatuses
{
    public const string Scheduled = "scheduled";
    public const string OnSale = "onSale";
    public const string SoldOut = "soldOut";
    public const string Closed = "closed";
    public const string Finished = "finished";
    public const string Cancelled = "cancelled";

    public static readonly IReadOnlyList<string> All = [Scheduled, OnSale, SoldOut, Closed, Finished, Cancelled];
}

/// <summary>The part of a match its sales window depends on.</summary>
public readonly record struct MatchTimeline(
    DateTimeOffset KickoffAt,
    DateTimeOffset SalesOpenAt,
    DateTimeOffset SalesCloseAt,
    bool SalesPaused,
    bool Cancelled);

/// <summary>Pure rules of the match catalogue: the sales window and what staff may enter.</summary>
public static class MatchesRules
{
    /// <summary>The time zone the catalogue's dates are read in; every stadium is in this country.</summary>
    public const string TimeZone = "Africa/Cairo";

    /// <summary>How long a match occupies a calendar, and when it counts as finished.</summary>
    public const int MatchMinutes = 120;

    /// <summary>Upper bound for a seat price (100,000.00), to catch a mistyped amount.</summary>
    public const long MaxPriceMinor = 10_000_000;

    private const int MaxDaysAhead = 730;

    public static DateTimeOffset EndsAt(DateTimeOffset kickoffAt) => kickoffAt.AddMinutes(MatchMinutes);

    /// <summary>
    /// The sales status before looking at seats: <see cref="SalesStatuses.OnSale"/> here only means
    /// that the window is open.
    /// </summary>
    public static string Window(in MatchTimeline match, DateTimeOffset now)
    {
        if (match.Cancelled)
        {
            return SalesStatuses.Cancelled;
        }

        if (now >= EndsAt(match.KickoffAt))
        {
            return SalesStatuses.Finished;
        }

        if (match.SalesPaused || now >= match.SalesCloseAt)
        {
            return SalesStatuses.Closed;
        }

        return now < match.SalesOpenAt ? SalesStatuses.Scheduled : SalesStatuses.OnSale;
    }

    public static string SalesStatus(in MatchTimeline match, int seatsLeft, DateTimeOffset now)
    {
        var window = Window(match, now);
        return window == SalesStatuses.OnSale && seatsLeft <= 0 ? SalesStatuses.SoldOut : window;
    }

    /// <summary>Sales end an hour before kick-off unless staff say otherwise.</summary>
    public static DateTimeOffset DefaultSalesClose(DateTimeOffset kickoffAt, DateTimeOffset salesOpenAt)
    {
        var hourBefore = kickoffAt.AddHours(-1);
        return hourBefore > salesOpenAt ? hourBefore : kickoffAt;
    }

    /// <summary>Staff change what is still to come; a match that was cancelled or is over stays as it was.</summary>
    public static bool IsEditable(in MatchTimeline match, DateTimeOffset now) =>
        Window(match, now) is not (SalesStatuses.Cancelled or SalesStatuses.Finished);

    /// <summary>A kick-off that staff may enter: in the future, and not years away by a slip of the finger.</summary>
    public static bool IsPlannable(DateTimeOffset kickoffAt, DateTimeOffset now) =>
        kickoffAt > now && kickoffAt < now.AddDays(MaxDaysAhead);

    /// <summary>Instants of the programme are kept in whole seconds, so that what a client read and sends back compares equal.</summary>
    public static DateTimeOffset WholeSeconds(DateTimeOffset instant) =>
        new(instant.UtcTicks - (instant.UtcTicks % TimeSpan.TicksPerSecond), TimeSpan.Zero);

    /// <summary>The address of a match: the two teams, numbered from their second meeting on.</summary>
    public static string FreeSlug(string slug, IReadOnlySet<string> taken)
    {
        var candidate = slug;
        for (var number = 2; taken.Contains(candidate); number++)
        {
            candidate = $"{slug}-{number}";
        }

        return candidate;
    }

    public static bool IsValidPrice(long priceMinor) => priceMinor is > 0 and <= MaxPriceMinor;

    /// <summary>
    /// A sales window has to open before it closes and cannot outlive the start of the match by
    /// more than the match itself.
    /// </summary>
    public static bool IsValidWindow(DateTimeOffset kickoffAt, DateTimeOffset salesOpenAt, DateTimeOffset salesCloseAt) =>
        salesOpenAt < salesCloseAt && salesCloseAt <= EndsAt(kickoffAt);
}
