using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;

namespace Maq3ad.Platform.Api.Matches;

public sealed class Team
{
    public required Guid Id { get; init; }

    public required string Slug { get; init; }

    public required Localized Name { get; set; }

    public required string Short { get; set; }

    public required string PrimaryColor { get; set; }

    public required string SecondaryColor { get; set; }
}

public sealed class Competition
{
    public required Guid Id { get; init; }

    public required string Slug { get; init; }

    public required Localized Name { get; set; }
}

public sealed class Stadium
{
    public required Guid Id { get; init; }

    public required string Slug { get; init; }

    public required Localized Name { get; set; }

    public required Localized City { get; set; }

    /// <summary>IANA id; kick-offs and dates of this stadium's matches are read in it.</summary>
    public required string TimeZone { get; set; }

    /// <summary>The layout new matches are sold with.</summary>
    public required string LayoutKey { get; set; }

    public required string LayoutVersion { get; set; }

    public required int SeatCount { get; set; }

    public List<SeatCategory> Categories { get; } = [];
}

/// <summary>A price category of a stadium. Which seats belong to it is part of the layout.</summary>
public sealed class SeatCategory
{
    public Guid StadiumId { get; init; }

    public required int CategoryId { get; init; }

    public required Localized Name { get; set; }

    public required string Color { get; set; }
}

public sealed class Match : IVersioned
{
    public required Guid Id { get; init; }

    public required string Slug { get; init; }

    public required Guid CompetitionId { get; init; }

    public Competition Competition { get; init; } = null!;

    public Localized? Round { get; init; }

    public required Guid HomeTeamId { get; init; }

    public Team HomeTeam { get; init; } = null!;

    public required Guid AwayTeamId { get; init; }

    public Team AwayTeam { get; init; } = null!;

    public required Guid StadiumId { get; init; }

    public Stadium Stadium { get; init; } = null!;

    /// <summary>
    /// Fixed when the match is created: the seat numbers of its claims and tickets only mean
    /// something in this version of the layout.
    /// </summary>
    public required string LayoutKey { get; init; }

    public required string LayoutVersion { get; init; }

    public required int SeatCount { get; init; }

    public required DateTimeOffset KickoffAt { get; set; }

    public required DateTimeOffset SalesOpenAt { get; set; }

    public required DateTimeOffset SalesCloseAt { get; set; }

    public bool SalesPaused { get; set; }

    public DateTimeOffset? CancelledAt { get; set; }

    public string? CancelReason { get; set; }

    public required DateTimeOffset CreatedAt { get; init; }

    /// <summary>What each category costs in this match. A category without a price is not sold.</summary>
    public List<MatchPrice> Prices { get; } = [];

    public int Version { get; set; } = 1;

    public MatchTimeline Timeline => new(KickoffAt, SalesOpenAt, SalesCloseAt, SalesPaused, CancelledAt is not null);

    public Localized Title => new($"{HomeTeam.Name.Ar} × {AwayTeam.Name.Ar}", $"{HomeTeam.Name.En} v {AwayTeam.Name.En}");
}

public sealed class MatchPrice
{
    public Guid MatchId { get; init; }

    public required int CategoryId { get; init; }

    public required long PriceMinor { get; set; }
}
