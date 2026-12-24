using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Matches;
using Maq3ad.Platform.Api.Schedule;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Ticketing;

/// <summary>The matches in "my schedule": ticket orders, and baskets that still wait to become one.</summary>
internal sealed class TicketSchedule(PlatformDbContext db, TimeProvider time) : IScheduleSource
{
    public string Kind => ScheduleKinds.Match;

    public async Task<IReadOnlyList<ScheduleItem>> ListAsync(
        Guid userId, ScheduleFilter filter, CancellationToken cancellationToken)
    {
        var now = time.Now();
        var orders = Orders(userId);
        if (filter.EndsAfter is { } endsAfter)
        {
            var kickoffAfter = endsAfter.AddMinutes(-MatchesRules.MatchMinutes);
            orders = orders.Where(order => order.Match.KickoffAt > kickoffAfter);
        }

        if (filter.StartsBefore is { } startsBefore)
        {
            orders = orders.Where(order => order.Match.KickoffAt < startsBefore);
        }

        if (filter.Statuses is { } wanted)
        {
            // Two of the schedule's statuses are read from the clock, so the rows they may come from
            // are fetched and the exact status is compared below.
            var stored = wanted
                .SelectMany<string, string>(status => status switch
                {
                    ScheduleStatuses.Completed => [OrderStatuses.Confirmed],
                    ScheduleStatuses.Expired => [OrderStatuses.Expired, OrderStatuses.PendingPayment],
                    _ => [status],
                })
                .Distinct()
                .ToArray();
            orders = orders.Where(order => stored.Contains(order.Status));
        }

        var items = (await orders.ToListAsync(cancellationToken)).Select(order => Item(order, now)).ToList();
        items.AddRange(await BasketsAsync(userId, filter, now, cancellationToken));
        return filter.Statuses is null ? items : [.. items.Where(item => filter.Statuses.Contains(item.Status))];
    }

    public async Task<ScheduleItem?> FindAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        var order = await Orders(userId).SingleOrDefaultAsync(row => row.Id == id, cancellationToken);
        return order is null ? null : Item(order, time.Now());
    }

    private IQueryable<TicketOrder> Orders(Guid userId) => db.TicketOrders.AsNoTracking()
        .Include(order => order.Seats)
        .Include(order => order.Match).ThenInclude(match => match.Competition)
        .Include(order => order.Match).ThenInclude(match => match.HomeTeam)
        .Include(order => order.Match).ThenInclude(match => match.AwayTeam)
        .Include(order => order.Match).ThenInclude(match => match.Stadium)
        .AsSplitQuery()
        .Where(order => order.UserId == userId);

    /// <summary>
    /// Seats in a basket are not an order yet: they have no reference, and the place to go on is the
    /// seat page of their match.
    /// </summary>
    private async Task<IEnumerable<ScheduleItem>> BasketsAsync(
        Guid userId, ScheduleFilter filter, DateTimeOffset now, CancellationToken cancellationToken)
    {
        if (filter.Statuses is { } wanted && !wanted.Contains(ScheduleStatuses.Held))
        {
            return [];
        }

        var holds = await db.SeatHolds.AsNoTracking()
            .Where(hold => hold.UserId == userId && hold.ExpiresAt > now)
            .ToListAsync(cancellationToken);
        if (holds.Count == 0)
        {
            return [];
        }

        var matchIds = holds.Select(hold => hold.MatchId).ToArray();
        var matches = await db.Matches.AsNoTracking()
            .Include(match => match.Competition)
            .Include(match => match.HomeTeam)
            .Include(match => match.AwayTeam)
            .Include(match => match.Stadium)
            .Where(match => matchIds.Contains(match.Id))
            .ToDictionaryAsync(match => match.Id, cancellationToken);
        var seats = await db.SeatClaims
            .Where(claim => matchIds.Contains(claim.MatchId) && claim.UserId == userId && claim.OrderId == null && claim.ExpiresAt > now)
            .GroupBy(claim => claim.MatchId)
            .Select(group => new { group.Key, Count = group.Count(), Total = group.Sum(claim => claim.PriceMinor + claim.FeeMinor) })
            .ToDictionaryAsync(group => group.Key, cancellationToken);
        return
        [
            .. from hold in holds
               where seats.ContainsKey(hold.MatchId)
               let match = matches[hold.MatchId]
               where (filter.EndsAfter is null || MatchesRules.EndsAt(match.KickoffAt) > filter.EndsAfter)
                   && (filter.StartsBefore is null || match.KickoffAt < filter.StartsBefore)
               select Item(
                   match, hold.Id, "", ScheduleStatuses.Held, seats[hold.MatchId].Count, seats[hold.MatchId].Total,
                   hold.ExpiresAt, confirmedAt: null, notice: null, $"/matches/{match.Slug}/seats"),
        ];
    }

    private static ScheduleItem Item(TicketOrder order, DateTimeOffset now)
    {
        var status = TicketingRules.EffectiveStatus(order.Status, order.PaymentDueAt, now) switch
        {
            OrderStatuses.Confirmed when now >= MatchesRules.EndsAt(order.Match.KickoffAt) => ScheduleStatuses.Completed,
            var current => current,
        };
        // A new date is news for as long as the customer can answer it; a cancellation by staff stays news.
        var notice = order.NoticeKind != ChangeNoticeKinds.MatchRescheduled || order.AwaitsAnswerAt(order.Match.KickoffAt, now)
            ? order.NoticeKind
            : null;
        return Item(
            order.Match, order.Id, order.Code, status, order.Seats.Count, order.TotalMinor,
            status == ScheduleStatuses.PendingPayment ? order.PaymentDueAt : null, order.ConfirmedAt, notice,
            $"/bookings/tickets/{order.Id}");
    }

    private static ScheduleItem Item(
        Match match, Guid id, string code, string status, int quantity, long totalMinor, DateTimeOffset? deadlineAt,
        DateTimeOffset? confirmedAt, string? notice, string path) => new(
        ScheduleKinds.Match,
        id,
        code,
        status,
        match.Title,
        match.Round is { } round
            ? new Localized($"{match.Competition.Name.Ar} · {round.Ar}", $"{match.Competition.Name.En} · {round.En}")
            : match.Competition.Name,
        new SchedulePlace(match.Stadium.Name, match.Stadium.City),
        match.KickoffAt,
        MatchesRules.EndsAt(match.KickoffAt),
        match.Stadium.TimeZone,
        quantity,
        totalMinor,
        Money.Currency,
        deadlineAt,
        confirmedAt,
        notice,
        path);
}
