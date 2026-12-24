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

public sealed class Stadium : IVersioned
{
    public required Guid Id { get; init; }

    public required string Slug { get; init; }

    public required Localized Name { get; set; }

    public required Localized City { get; set; }

    /// <summary>IANA id; kick-offs and dates of this stadium's matches are read in it.</summary>
    public required string TimeZone { get; set; }

    /// <summary>The layout new matches are sold with. The key stays, the version changes when staff edit the stadium.</summary>
    public required string LayoutKey { get; init; }

    public required string LayoutVersion { get; set; }

    public StadiumLayoutVersion Layout { get; init; } = null!;

    public required int SeatCount { get; set; }

    /// <summary>
    /// A copy of the categories of the current layout, for the release before layouts had versions. Nothing
    /// here reads it: the categories of a match are those of <see cref="Match.Layout"/>.
    /// </summary>
    public List<SeatCategory> Categories { get; } = [];

    /// <summary>False when no new matches are planned here. The existing ones go on.</summary>
    public bool Active { get; set; } = true;

    public int Version { get; set; } = 1;
}

/// <summary>
/// One version of a stadium's layout. Neither it nor its document ever changes, the database refuses: the
/// seat numbers of claims and tickets only mean something in it. Staff who edit a stadium add a version.
/// </summary>
public sealed class StadiumLayoutVersion
{
    public required string Key { get; init; }

    public required string Version { get; init; }

    /// <summary>All seats, closed ones included.</summary>
    public required int SeatCount { get; init; }

    /// <summary>The seats that belong to a category.</summary>
    public required int SellableSeats { get; init; }

    public required DateTimeOffset CreatedAt { get; init; }

    /// <summary>The member of staff who made it; null when it came with the application.</summary>
    public Guid? CreatedBy { get; init; }

    public List<StadiumLayoutCategory> Categories { get; } = [];
}

/// <summary>The large parts of a <see cref="StadiumLayoutVersion"/>, apart from it so that no list of matches loads them.</summary>
public sealed class StadiumLayoutDocument
{
    public required string Key { get; init; }

    public required string Version { get; init; }

    /// <summary>The JSON that <see cref="StadiumLayout.Parse"/> reads and clients get, byte for byte.</summary>
    public required byte[] Document { get; init; }

    /// <summary>What the panel's builder needs to open the layout again. Stored for it and never read here.</summary>
    public string? Design { get; init; }
}

/// <summary>
/// A price category of a layout version. Which seats belong to it is part of the document; how it is called
/// and shown is not, and may change.
/// </summary>
public sealed class StadiumLayoutCategory
{
    public string Key { get; init; } = null!;

    public string Version { get; init; } = null!;

    public required int CategoryId { get; init; }

    public required Localized Name { get; set; }

    public required string Color { get; set; }
}

/// <summary>See <see cref="Stadium.Categories"/>.</summary>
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

    public StadiumLayoutVersion Layout { get; init; } = null!;

    /// <summary>All seats of the layout, closed ones included.</summary>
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
