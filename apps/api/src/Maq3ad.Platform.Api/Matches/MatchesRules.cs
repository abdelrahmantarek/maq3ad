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

/// <summary>Pure rules of the match catalogue: the sales window, fees and rescheduling.</summary>
public static class MatchesRules
{
    /// <summary>How long a match occupies a calendar, and when it counts as finished.</summary>
    public const int MatchMinutes = 120;

    /// <summary>Upper bound for a seat price (100,000.00), to catch a mistyped amount.</summary>
    public const long MaxPriceMinor = 10_000_000;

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

    /// <summary>
    /// The service fee of one seat, rounded per seat so that the totals shown always add up.
    /// </summary>
    public static long Fee(long priceMinor, decimal feeRatePercent) =>
        (long)Math.Round(priceMinor * feeRatePercent / 100m, MidpointRounding.AwayFromZero);

    public static bool IsValidPrice(long priceMinor) => priceMinor is > 0 and <= MaxPriceMinor;

    /// <summary>
    /// A sales window has to open before it closes and cannot outlive the start of the match by
    /// more than the match itself.
    /// </summary>
    public static bool IsValidWindow(DateTimeOffset kickoffAt, DateTimeOffset salesOpenAt, DateTimeOffset salesCloseAt) =>
        salesOpenAt < salesCloseAt && salesCloseAt <= EndsAt(kickoffAt);
}
