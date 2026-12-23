using System.Diagnostics.CodeAnalysis;
using Maq3ad.Platform.Api.Common;

namespace Maq3ad.Platform.Api.Matches;

public sealed record TeamInfo(Guid Id, string Slug, Localized Name, string Short, IReadOnlyList<string> Colors)
{
    public static TeamInfo From(Team team) =>
        new(team.Id, team.Slug, team.Name, team.Short, [team.PrimaryColor, team.SecondaryColor]);
}

public sealed record CompetitionInfo(Guid Id, string Slug, Localized Name)
{
    public static CompetitionInfo From(Competition competition) => new(competition.Id, competition.Slug, competition.Name);
}

public sealed record StadiumRef(Guid Id, string Slug, Localized Name, Localized City, string TimeZone)
{
    public static StadiumRef From(Stadium stadium) =>
        new(stadium.Id, stadium.Slug, stadium.Name, stadium.City, stadium.TimeZone);
}

public record MatchSummary
{
    public required Guid Id { get; init; }

    public required string Slug { get; init; }

    public required CompetitionInfo Competition { get; init; }

    public required Localized? Round { get; init; }

    public required TeamInfo Home { get; init; }

    public required TeamInfo Away { get; init; }

    public required StadiumRef Stadium { get; init; }

    public required DateTimeOffset KickoffAt { get; init; }

    /// <summary>One of <see cref="SalesStatuses"/>.</summary>
    public required string SalesStatus { get; init; }

    public required DateTimeOffset SalesOpenAt { get; init; }

    public required DateTimeOffset SalesCloseAt { get; init; }

    /// <summary>The cheapest seat still available, fee included.</summary>
    public required long? FromTotalMinor { get; init; }

    /// <summary>Null unless the match is on sale.</summary>
    public required int? SeatsLeft { get; init; }

    public required string Currency { get; init; }
}

public sealed record MatchCategory(
    int Id, Localized Name, string Color, long PriceMinor, long FeeMinor, long TotalMinor, int SeatsLeft);

public sealed record MatchPolicy(
    int MaxSeatsPerCustomer,
    int HoldMinutes,
    int PaymentMinutes,
    int CancelUntilHoursBefore,
    decimal FeeRatePercent,
    int GatesOpenHoursBefore);

public sealed record MatchDetail : MatchSummary
{
    [SetsRequiredMembers]
    public MatchDetail(
        MatchSummary summary, IReadOnlyList<MatchCategory> categories, string layoutKey, string layoutVersion, int seatCount,
        MatchPolicy policy, DateTimeOffset cancelDeadlineAt, DateTimeOffset serverTime)
        : base(summary)
    {
        Categories = categories;
        LayoutKey = layoutKey;
        LayoutVersion = layoutVersion;
        SeatCount = seatCount;
        Policy = policy;
        CancelDeadlineAt = cancelDeadlineAt;
        ServerTime = serverTime;
    }

    public IReadOnlyList<MatchCategory> Categories { get; }

    public string LayoutKey { get; }

    public string LayoutVersion { get; }

    public int SeatCount { get; }

    public MatchPolicy Policy { get; }

    public DateTimeOffset CancelDeadlineAt { get; }

    public DateTimeOffset ServerTime { get; }
}

public sealed record MatchQuery(
    DateOnly? From = null, DateOnly? To = null, Guid? TeamId = null, Guid? CompetitionId = null, string? Status = null,
    int? Page = null, int? PageSize = null);
