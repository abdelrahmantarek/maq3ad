using System.Linq.Expressions;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Ticketing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Matches;

/// <summary>The public catalogue: matches with what is left of them, and the lists behind the filters.</summary>
public sealed class MatchesService(
    PlatformDbContext db, SeatMaps seatMaps, StadiumLayouts layouts, IOptions<TicketingOptions> ticketing, TimeProvider time)
{
    /// <summary>
    /// A match with everything a summary shows. Read-only. One query on purpose: a layout has a
    /// handful of categories, so repeating them for every price is cheaper than another round trip.
    /// </summary>
    public IQueryable<Match> Catalogue => db.Matches.AsNoTracking()
        .Include(match => match.Competition)
        .Include(match => match.HomeTeam)
        .Include(match => match.AwayTeam)
        .Include(match => match.Stadium)
        .Include(match => match.Layout).ThenInclude(layout => layout.Categories)
        .Include(match => match.Prices)
        .AsSingleQuery();

    public async Task<Result<Paged<MatchSummary>>> ListAsync(MatchQuery query, CancellationToken cancellationToken)
    {
        var now = time.Now();
        var filtered = Filter(Catalogue, query, now);
        if (filtered.Failed)
        {
            return filtered.Error;
        }

        var matches = filtered.Value;
        if (query.From is null && query.Status != SalesStatuses.Finished)
        {
            // Past matches are only shown to somebody who asks for them.
            var finishedBefore = now.AddMinutes(-MatchesRules.MatchMinutes);
            matches = matches.Where(match => match.KickoffAt > finishedBefore);
        }

        return await PageAsync(matches, query, (match, seats) => Summarize(match, seats, now), now, cancellationToken);
    }

    public async Task<MatchDetail?> FindAsync(string slug, CancellationToken cancellationToken)
    {
        var match = await Catalogue.SingleOrDefaultAsync(row => row.Slug == slug, cancellationToken);
        if (match is null)
        {
            return null;
        }

        var now = time.Now();
        var policy = ticketing.Value;
        var seats = await SeatsOfAsync(match.Id, cancellationToken);
        return new MatchDetail(
            Summarize(match, seats, now),
            Categories(match, seats, now),
            match.LayoutKey,
            match.LayoutVersion,
            match.SeatCount,
            new MatchPolicy(
                policy.MaxSeatsPerCustomer, policy.HoldMinutes, policy.PaymentMinutes,
                policy.CancelUntilHoursBefore, policy.FeeRatePercent, policy.GatesOpenHoursBefore),
            TicketingRules.CancelDeadline(match.KickoffAt, policy.CancelUntilHoursBefore),
            now);
    }

    public async Task<IReadOnlyList<TeamInfo>> TeamsAsync(CancellationToken cancellationToken) =>
        [.. (await db.Teams.AsNoTracking().OrderBy(team => team.Slug).ToListAsync(cancellationToken)).Select(TeamInfo.From)];

    public async Task<IReadOnlyList<CompetitionInfo>> CompetitionsAsync(CancellationToken cancellationToken) =>
        [.. (await db.Competitions.AsNoTracking().OrderBy(row => row.Slug).ToListAsync(cancellationToken)).Select(CompetitionInfo.From)];

    public async Task<IReadOnlyList<PanelStadium>> StadiumsAsync(CancellationToken cancellationToken)
    {
        var stadiums = await db.Stadiums.AsNoTracking().Include(row => row.Layout).ThenInclude(layout => layout.Categories)
            .OrderBy(row => row.Slug).ToListAsync(cancellationToken);
        var described = new List<PanelStadium>(stadiums.Count);
        foreach (var stadium in stadiums)
        {
            var layout = await layouts.GetAsync(db, stadium.LayoutKey, stadium.LayoutVersion, cancellationToken);
            described.Add(new PanelStadium(
                stadium.Id, stadium.Slug, stadium.Name, stadium.City, stadium.TimeZone,
                [
                    .. stadium.Layout.Categories.OrderBy(category => category.CategoryId).Select(category => new PanelSeatCategory(
                        category.CategoryId, category.Name, category.Color, layout.SeatsByCategory.GetValueOrDefault(category.CategoryId))),
                ]));
        }

        return described;
    }

    /// <summary>Summaries of the given matches, for orders and calendars. Cancelled and past ones included.</summary>
    public async Task<IReadOnlyDictionary<Guid, MatchSummary>> SummariesAsync(
        IReadOnlyCollection<Guid> matchIds, CancellationToken cancellationToken)
    {
        if (matchIds.Count == 0)
        {
            return new Dictionary<Guid, MatchSummary>();
        }

        var now = time.Now();
        var matches = await Catalogue.Where(match => matchIds.Contains(match.Id)).ToListAsync(cancellationToken);
        var seats = await seatMaps.GetAsync(matchIds, cancellationToken);
        return matches.ToDictionary(match => match.Id, match => Summarize(match, seats[match.Id], now));
    }

    public MatchSummary Summarize(Match match, SeatSnapshot seats, DateTimeOffset now)
    {
        var left = seats.SeatsLeft(now);
        var status = MatchesRules.SalesStatus(match.Timeline, left, now);
        var byCategory = seats.SeatsLeftByCategory(now);
        var cheapest = status is SalesStatuses.OnSale or SalesStatuses.Scheduled
            ? match.Prices.Where(price => byCategory.GetValueOrDefault(price.CategoryId) > 0).Min(price => (long?)price.PriceMinor)
            : null;
        return new MatchSummary
        {
            Id = match.Id,
            Slug = match.Slug,
            Competition = CompetitionInfo.From(match.Competition),
            Round = match.Round,
            Home = TeamInfo.From(match.HomeTeam),
            Away = TeamInfo.From(match.AwayTeam),
            Stadium = StadiumRef.From(match.Stadium),
            KickoffAt = match.KickoffAt,
            SalesStatus = status,
            SalesOpenAt = match.SalesOpenAt,
            SalesCloseAt = match.SalesCloseAt,
            FromTotalMinor = cheapest + (cheapest is { } price ? Fee(price) : 0),
            SeatsLeft = status == SalesStatuses.OnSale ? left : null,
            Currency = Money.Currency,
        };
    }

    public IReadOnlyList<MatchCategory> Categories(Match match, SeatSnapshot seats, DateTimeOffset now)
    {
        var left = seats.SeatsLeftByCategory(now);
        return
        [
            .. from category in match.Layout.Categories
               join price in match.Prices on category.CategoryId equals price.CategoryId
               orderby category.CategoryId
               select new MatchCategory(
                   category.CategoryId, category.Name, category.Color, price.PriceMinor, Fee(price.PriceMinor),
                   price.PriceMinor + Fee(price.PriceMinor), left.GetValueOrDefault(category.CategoryId)),
        ];
    }

    /// <summary>
    /// Applies the filters both surfaces share. Dates are days in the time zone of the stadium, and
    /// <c>to</c> is the last day included.
    /// </summary>
    public static Result<IQueryable<Match>> Filter(IQueryable<Match> matches, MatchQuery query, DateTimeOffset now)
    {
        var checks = new InputChecks()
            .That(query.Status is null || SalesStatuses.All.Contains(query.Status), "status", FieldErrors.Invalid)
            .That(IsSensible(query.From), "from", FieldErrors.OutOfRange)
            .That(IsSensible(query.To), "to", FieldErrors.OutOfRange);
        if (checks.Failed(out var error))
        {
            return error;
        }

        var zone = ZonedTime.Zone(MatchesRules.TimeZone);
        if (query.From is { } from)
        {
            var start = ZonedTime.StartOfDay(from, zone);
            matches = matches.Where(match => match.KickoffAt >= start);
        }

        if (query.To is { } to)
        {
            var end = ZonedTime.EndOfDay(to, zone);
            matches = matches.Where(match => match.KickoffAt < end);
        }

        if (query.TeamId is { } teamId)
        {
            matches = matches.Where(match => match.HomeTeamId == teamId || match.AwayTeamId == teamId);
        }

        if (query.CompetitionId is { } competitionId)
        {
            matches = matches.Where(match => match.CompetitionId == competitionId);
        }

        return Result<IQueryable<Match>>.Of(query.Status is null ? matches : matches.Where(InWindow(query.Status, now)));
    }

    /// <summary>One page of matches, ordered by kick-off, each with its seats.</summary>
    public async Task<Paged<T>> PageAsync<T>(
        IQueryable<Match> matches, MatchQuery query, Func<Match, SeatSnapshot, T> map, DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        var page = new PageRequest(query.Page, query.PageSize);
        var ordered = matches.OrderBy(match => match.KickoffAt).ThenBy(match => match.Id);
        Paged<Match> found;
        if (query.Status is SalesStatuses.OnSale or SalesStatuses.SoldOut)
        {
            // Whether an open match is sold out is known from its seats, not from its row. Only
            // matches with an open sales window get here, so there are never many.
            var open = await ordered.ToListAsync(cancellationToken);
            var seats = await seatMaps.GetAsync([.. open.Select(match => match.Id)], cancellationToken);
            found = open
                .Where(match => MatchesRules.SalesStatus(match.Timeline, seats[match.Id].SeatsLeft(now), now) == query.Status)
                .ToList()
                .ToPaged(page);
        }
        else
        {
            found = await ordered.ToPagedAsync(page, cancellationToken);
        }

        var snapshots = await seatMaps.GetAsync([.. found.Items.Select(match => match.Id)], cancellationToken);
        return found.Map(match => map(match, snapshots[match.Id]));
    }

    public async Task<SeatSnapshot> SeatsOfAsync(Guid matchId, CancellationToken cancellationToken) =>
        await seatMaps.FindAsync(matchId, cancellationToken)
        ?? throw new InvalidOperationException($"Match {matchId} has no seat revision.");

    private static bool IsSensible(DateOnly? date) => date is null or { Year: >= 2000 and <= 2100 };

    private long Fee(long priceMinor) => Money.Fee(priceMinor, ticketing.Value.FeeRatePercent);

    /// <summary><see cref="MatchesRules.Window"/> as a query.</summary>
    private static Expression<Func<Match, bool>> InWindow(string status, DateTimeOffset now)
    {
        var finishedBefore = now.AddMinutes(-MatchesRules.MatchMinutes);
        return status switch
        {
            SalesStatuses.Cancelled => match => match.CancelledAt != null,
            SalesStatuses.Finished => match => match.CancelledAt == null && match.KickoffAt <= finishedBefore,
            SalesStatuses.Closed => match => match.CancelledAt == null && match.KickoffAt > finishedBefore
                && (match.SalesPaused || match.SalesCloseAt <= now),
            SalesStatuses.Scheduled => match => match.CancelledAt == null && match.KickoffAt > finishedBefore
                && !match.SalesPaused && match.SalesCloseAt > now && match.SalesOpenAt > now,
            _ => match => match.CancelledAt == null && match.KickoffAt > finishedBefore
                && !match.SalesPaused && match.SalesCloseAt > now && match.SalesOpenAt <= now,
        };
    }
}
