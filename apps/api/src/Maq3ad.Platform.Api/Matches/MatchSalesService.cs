using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Ticketing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Matches;

/// <summary>
/// Sales figures. They are counted from the seat claims, which also hold seats sold outside the
/// site: a claim without a deadline is a sold seat, its price and fee are what it brought in, and
/// it was sold when it was claimed. Seats given back are no longer counted.
/// </summary>
public sealed class MatchSalesService(
    PlatformDbContext db, StadiumLayouts layouts, IOptions<PlatformOptions> platform, TimeProvider time)
{
    private static readonly int[] Periods = [7, 30, 90];

    public async Task<MatchSales?> FindAsync(Guid matchId, CancellationToken cancellationToken)
    {
        var match = await db.Matches.AsNoTracking()
            .Include(row => row.Prices)
            .Include(row => row.Stadium)
            .Include(row => row.Layout).ThenInclude(layout => layout.Categories)
            .AsSingleQuery()
            .SingleOrDefaultAsync(row => row.Id == matchId, cancellationToken);
        if (match is null)
        {
            return null;
        }

        var now = time.Now();
        var counted = await db.SeatClaims
            .Where(claim => claim.MatchId == matchId && (claim.ExpiresAt == null || claim.ExpiresAt > now))
            .GroupBy(claim => claim.CategoryId)
            .Select(group => new
            {
                group.Key,
                Sold = group.Count(claim => claim.ExpiresAt == null),
                Held = group.Count(claim => claim.ExpiresAt != null),
                Revenue = group.Where(claim => claim.ExpiresAt == null).Sum(claim => claim.PriceMinor + claim.FeeMinor),
            })
            .ToDictionaryAsync(group => group.Key, cancellationToken);
        var checkedIn = await db.Tickets.CountAsync(
            ticket => ticket.MatchId == matchId && ticket.Status == TicketStatuses.Used, cancellationToken);

        var layout = await layouts.GetAsync(db, match.LayoutKey, match.LayoutVersion, cancellationToken);
        var categories = match.Layout.Categories.OrderBy(category => category.CategoryId)
            .Select(category =>
            {
                var sales = counted.GetValueOrDefault(category.CategoryId);
                return new CategorySales(
                    category.CategoryId, category.Name, layout.SeatsByCategory.GetValueOrDefault(category.CategoryId),
                    sales?.Sold ?? 0, sales?.Held ?? 0, sales?.Revenue ?? 0);
            })
            .ToList();
        var offered = match.Prices.Select(price => price.CategoryId).ToHashSet();
        var zone = ZonedTime.Zone(match.Stadium.TimeZone);
        var sold = categories.Sum(category => category.Sold);
        var days = sold == 0 ? [] : await ByDayAsync(matchId, from: null, match.Stadium.TimeZone, cancellationToken);
        return new MatchSales(
            matchId,
            layout.SellableSeats,
            sold,
            categories.Sum(category => category.Held),
            categories.Where(category => offered.Contains(category.CategoryId)).Sum(category => category.Seats - category.Sold - category.Held),
            categories.Sum(category => category.RevenueMinor),
            checkedIn,
            categories,
            days.Count == 0 ? [] : Fill(days, days[0].Date, ZonedTime.LocalDate(Earlier(now, match.KickoffAt), zone)));
    }

    /// <summary>
    /// The last <paramref name="days"/> days across all matches, and the totals of every match that
    /// is still to come or was played in that time.
    /// </summary>
    public async Task<Result<MatchesOverview>> OverviewAsync(int? days, CancellationToken cancellationToken)
    {
        var length = days ?? 30;
        if (!Periods.Contains(length))
        {
            return InputChecks.Fail("days", FieldErrors.Invalid);
        }

        var now = time.Now();
        var zone = ZonedTime.Zone(platform.Value.TimeZone);
        var today = ZonedTime.LocalDate(now, zone);
        var first = today.AddDays(1 - length);
        var from = ZonedTime.StartOfDay(first, zone);
        var byDay = Fill(await ByDayAsync(matchId: null, from, platform.Value.TimeZone, cancellationToken), first, today);

        var matches = await db.Matches.AsNoTracking()
            .Include(match => match.HomeTeam)
            .Include(match => match.AwayTeam)
            .Include(match => match.Layout)
            .Where(match => match.CancelledAt == null && match.KickoffAt >= from)
            .OrderBy(match => match.KickoffAt).ThenBy(match => match.Id)
            .ToListAsync(cancellationToken);
        var ids = matches.Select(match => match.Id).ToArray();
        var totals = await db.SeatClaims
            .Where(claim => ids.Contains(claim.MatchId) && claim.ExpiresAt == null)
            .GroupBy(claim => claim.MatchId)
            .Select(group => new { group.Key, Sold = group.Count(), Revenue = group.Sum(claim => claim.PriceMinor + claim.FeeMinor) })
            .ToDictionaryAsync(group => group.Key, cancellationToken);
        return new MatchesOverview(
            matches.Count(match => match.KickoffAt > now),
            byDay.Sum(day => day.Tickets),
            byDay.Sum(day => day.RevenueMinor),
            Money.Currency,
            [
                .. matches.Select(match => new MatchTotals(
                    match.Id, match.Title, match.KickoffAt, totals.GetValueOrDefault(match.Id)?.Sold ?? 0, match.Layout.SellableSeats,
                    totals.GetValueOrDefault(match.Id)?.Revenue ?? 0)),
            ],
            byDay);
    }

    /// <summary>Sold seats per local day, oldest first; days without sales are missing.</summary>
    private async Task<List<DaySales>> ByDayAsync(
        Guid? matchId, DateTimeOffset? from, string timeZone, CancellationToken cancellationToken) =>
        await db.Database.SqlQuery<DaySales>(
            $"""
            SELECT ("ClaimedAt" AT TIME ZONE {timeZone})::date AS "Date", count(*)::int AS "Tickets",
                   sum("PriceMinor" + "FeeMinor")::bigint AS "RevenueMinor"
            FROM platform."SeatClaims"
            WHERE "ExpiresAt" IS NULL
              AND ({matchId}::uuid IS NULL OR "MatchId" = {matchId})
              AND ({from}::timestamptz IS NULL OR "ClaimedAt" >= {from})
            GROUP BY 1 ORDER BY 1
            """).ToListAsync(cancellationToken);

    private static List<DaySales> Fill(IReadOnlyCollection<DaySales> days, DateOnly first, DateOnly last)
    {
        var known = days.ToDictionary(day => day.Date);
        var end = days.Count == 0 ? last : Later(last, days.Max(day => day.Date));
        var filled = new List<DaySales>();
        for (var date = first; date <= end; date = date.AddDays(1))
        {
            filled.Add(known.GetValueOrDefault(date) ?? new DaySales(date, 0, 0));
        }

        return filled;
    }

    private static DateOnly Later(DateOnly one, DateOnly other) => one > other ? one : other;

    private static DateTimeOffset Earlier(DateTimeOffset one, DateTimeOffset other) => one < other ? one : other;
}
