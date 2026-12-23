using System.Diagnostics.CodeAnalysis;
using Maq3ad.Platform.Api.Common;

namespace Maq3ad.Platform.Api.Matches;

/// <summary>A match as staff see it: the public summary plus what was sold.</summary>
public sealed record PanelMatch : MatchSummary
{
    [SetsRequiredMembers]
    public PanelMatch(
        MatchSummary summary, IReadOnlyList<MatchCategory> categories, bool salesPaused, int sold, int held,
        long revenueMinor, int version)
        : base(summary)
    {
        Categories = categories;
        SalesPaused = salesPaused;
        Sold = sold;
        Held = held;
        RevenueMinor = revenueMinor;
        Version = version;
    }

    public IReadOnlyList<MatchCategory> Categories { get; }

    public bool SalesPaused { get; }

    public int Sold { get; }

    /// <summary>Seats in baskets and in orders awaiting payment.</summary>
    public int Held { get; }

    /// <summary>What the sold seats brought in, fees included.</summary>
    public long RevenueMinor { get; }

    public int Version { get; }
}

/// <summary>A stadium with its price categories, which the form of a new match asks a price for.</summary>
public sealed record PanelStadium(
    Guid Id, string Slug, Localized Name, Localized City, string TimeZone, IReadOnlyList<PanelSeatCategory> Categories);

public sealed record PanelSeatCategory(int Id, Localized Name, string Color, int Seats);

public sealed record PriceInput(int? CategoryId = null, long? PriceMinor = null);

public sealed record NewMatchRequest(
    Guid? CompetitionId = null,
    Localized? Round = null,
    Guid? HomeTeamId = null,
    Guid? AwayTeamId = null,
    Guid? StadiumId = null,
    DateTimeOffset? KickoffAt = null,
    DateTimeOffset? SalesOpenAt = null,
    DateTimeOffset? SalesCloseAt = null,
    IReadOnlyList<PriceInput>? Prices = null);

/// <param name="KickoffAt">A new kick-off needs a reason.</param>
/// <param name="SalesOpenAt">Unchanged when left out.</param>
/// <param name="SalesCloseAt">When left out it moves along with the kick-off.</param>
/// <param name="SalesPaused">Unchanged when left out.</param>
/// <param name="Prices">The categories to change; the others keep their price.</param>
/// <param name="Reason">Shown to the customers when the kick-off moves.</param>
/// <param name="Version">The version these changes are based on.</param>
public sealed record MatchChanges(
    DateTimeOffset? KickoffAt = null,
    DateTimeOffset? SalesOpenAt = null,
    DateTimeOffset? SalesCloseAt = null,
    bool? SalesPaused = null,
    IReadOnlyList<PriceInput>? Prices = null,
    string? Reason = null,
    int? Version = null);

public sealed record CancelMatchRequest(string? Reason = null, int? Version = null, string? RequestId = null);

public sealed record MatchSales(
    Guid MatchId,
    int SeatCount,
    int Sold,
    int Held,
    int Available,
    long RevenueMinor,
    int CheckedIn,
    IReadOnlyList<CategorySales> ByCategory,
    IReadOnlyList<DaySales> ByDay);

public sealed record CategorySales(int CategoryId, Localized Name, int Seats, int Sold, int Held, long RevenueMinor);

public sealed record DaySales(DateOnly Date, int Tickets, long RevenueMinor);

public sealed record MatchesOverview(
    int Upcoming,
    int TicketsSold,
    long RevenueMinor,
    string Currency,
    IReadOnlyList<MatchTotals> ByMatch,
    IReadOnlyList<DaySales> ByDay);

public sealed record MatchTotals(
    Guid MatchId, Localized Title, DateTimeOffset KickoffAt, int Sold, int SeatCount, long RevenueMinor);
