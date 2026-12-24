using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Matches;
using Maq3ad.Platform.Api.Schedule;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Ticketing;

/// <summary>A customer's orders and baskets when their account is exported, erased or merged.</summary>
internal sealed class TicketAccountData(
    PlatformDbContext db, OrderLifecycle lifecycle, SeatLedger ledger, TimeProvider time) : IAccountDataSource
{
    public string Section => "ticketOrders";

    public IReadOnlyCollection<Type> Covers { get; } = [typeof(TicketOrder), typeof(OrderEvent)];

    public async Task<object?> ExportAsync(Guid userId, CancellationToken cancellationToken)
    {
        var now = time.Now();
        var orders = await db.TicketOrders.AsNoTracking()
            .Include(order => order.Seats)
            .Include(order => order.Tickets)
            .Include(order => order.History)
            .Include(order => order.Match).ThenInclude(match => match.HomeTeam)
            .Include(order => order.Match).ThenInclude(match => match.AwayTeam)
            .AsSplitQuery()
            .Where(order => order.UserId == userId)
            .OrderBy(order => order.CreatedAt).ThenBy(order => order.Id)
            .ToListAsync(cancellationToken);
        var baskets = await db.SeatClaims.AsNoTracking()
            .Where(claim => claim.UserId == userId && claim.OrderId == null && claim.ExpiresAt > now)
            .OrderBy(claim => claim.MatchId).ThenBy(claim => claim.Seat)
            .Select(claim => new { claim.MatchId, claim.Seat, claim.ExpiresAt, claim.PriceMinor, claim.FeeMinor })
            .ToListAsync(cancellationToken);
        if (orders.Count == 0 && baskets.Count == 0)
        {
            return null;
        }

        return new
        {
            Orders = orders.Select(order => new
            {
                order.Id,
                order.Code,
                Status = TicketingRules.EffectiveStatus(order.Status, order.PaymentDueAt, now),
                Match = new { order.MatchId, order.Match.Title, order.Match.KickoffAt },
                Contact = new { Name = order.ContactName, Phone = order.ContactPhone },
                Seats = order.Seats.OrderBy(seat => seat.Seat).Select(SeatLine.From),
                Pricing = Pricing.Of(order.SubtotalMinor, order.FeesMinor),
                order.RefundedMinor,
                order.TermsVersion,
                Tickets = order.Tickets.OrderBy(ticket => ticket.Seat)
                    .Select(ticket => new { ticket.Id, ticket.Code, ticket.Seat, ticket.Status, ticket.UsedAt }),
                ChangeNotice = order.NoticeFor(order.Match.KickoffAt, now),
                order.CreatedAt,
                order.ConfirmedAt,
                order.CancelledAt,
                History = order.History.OrderBy(entry => entry.Id)
                    .Select(entry => new { entry.At, entry.From, entry.To, entry.Actor, entry.Reason }),
            }),
            HeldSeats = baskets,
        };
    }

    public async Task<IReadOnlyList<ErasurePreviewItem>> PreviewErasureAsync(Guid userId, CancellationToken cancellationToken)
    {
        var now = time.Now();
        var orders = await Upcoming(userId, now).AsNoTracking()
            .Include(order => order.Tickets)
            .Include(order => order.Match).ThenInclude(match => match.HomeTeam)
            .Include(order => order.Match).ThenInclude(match => match.AwayTeam)
            .OrderBy(order => order.Match.KickoffAt).ThenBy(order => order.Id)
            .ToListAsync(cancellationToken);
        return
        [
            .. orders.Where(order => Decide(order, now) != CancelDecision.NotCancellable).Select(order => new ErasurePreviewItem(
                ScheduleKinds.Match, order.Id, order.Code, order.Match.Title, order.Match.KickoffAt,
                TicketingRules.Refundable(order.Status, order.TotalMinor, Decide(order, now)))),
        ];
    }

    public async Task EraseAsync(Erasure erasure, CancellationToken cancellationToken)
    {
        var (userId, now) = (erasure.UserId, erasure.At);
        var baskets = await BasketsOfAsync(userId, cancellationToken);
        foreach (var matchId in baskets)
        {
            await ledger.LockBasketAsync(matchId, userId, cancellationToken);
        }

        var changed = new List<Guid>(baskets);
        var actor = erasure.Channel == DataRequestChannels.Customer ? OrderActor.Customer() : OrderActor.System;
        foreach (var orderId in await Upcoming(userId, now).OrderBy(order => order.Id).Select(order => order.Id).ToListAsync(cancellationToken))
        {
            // Decided again on the locked row: the customer may have paid or walked in meanwhile.
            var order = (await lifecycle.LockAsync(orderId, cancellationToken))!;
            var decision = Decide(order, now);
            if (decision == CancelDecision.NotCancellable)
            {
                continue;
            }

            await lifecycle.CancelAsync(order, actor, notice: null, cancellationToken, refund: decision == CancelDecision.Allowed);
            changed.Add(order.MatchId);
        }

        foreach (var matchId in baskets)
        {
            await ledger.ReleaseHeldAsync(matchId, userId, keep: [], cancellationToken);
        }

        await db.SeatHolds.Where(hold => hold.UserId == userId).ExecuteDeleteAsync(cancellationToken);
        await ForgetAsync(db.TicketOrders.Where(order => order.UserId == userId), cancellationToken);
        await TouchAsync(changed, cancellationToken);
    }

    public async Task MergeAsync(Guid guestId, Guid memberId, CancellationToken cancellationToken)
    {
        var now = time.Now();
        var ordered = await db.TicketOrders.Where(order => order.UserId == guestId).Select(order => order.MatchId).ToListAsync(cancellationToken);
        var matchIds = (await BasketsOfAsync(guestId, cancellationToken)).Union(ordered).Order().ToList();
        foreach (var matchId in matchIds)
        {
            await ledger.LockBasketAsync(matchId, guestId, cancellationToken);
            await ledger.LockBasketAsync(matchId, memberId, cancellationToken);
        }

        await db.TicketOrders.Where(order => order.UserId == guestId).ExecuteUpdateAsync(
            set => set.SetProperty(order => order.UserId, memberId).SetProperty(order => order.Version, order => order.Version + 1),
            cancellationToken);
        foreach (var matchId in matchIds)
        {
            await ledger.MoveToMemberAsync(matchId, guestId, memberId, now, cancellationToken);
        }

        await TouchAsync(matchIds, cancellationToken);
    }

    public async Task<int> EraseStaleAsync(StaleCutoffs cutoffs, CancellationToken cancellationToken)
    {
        var (unpaidBefore, endedBefore) = (cutoffs.UnpaidBefore, cutoffs.EndedBefore);
        var kickoffBefore = endedBefore.AddMinutes(-MatchesRules.MatchMinutes);
        var stale = db.TicketOrders.Where(order => order.ContactName != null
            && (order.Match.KickoffAt < kickoffBefore
                || order.CancelledAt < endedBefore
                || (order.ConfirmedAt == null && (order.PaymentDueAt < unpaidBefore || order.CancelledAt < unpaidBefore))));
        var forgotten = await db.InTransactionAsync<int>(
            async token => await ForgetAsync(stale, token), cancellationToken);
        return forgotten.Value;
    }

    /// <summary>
    /// Empties everything a person wrote or was called, in the orders and in their history. What is
    /// left says which seats were sold when and for how much, and nothing about to whom.
    /// </summary>
    private async Task<int> ForgetAsync(IQueryable<TicketOrder> orders, CancellationToken cancellationToken)
    {
        await db.Set<OrderEvent>().Where(entry => entry.Reason != null && orders.Any(order => order.Id == entry.OrderId))
            .ExecuteUpdateAsync(set => set.SetProperty(entry => entry.Reason, (string?)null), cancellationToken);
        return await orders.ExecuteUpdateAsync(
            set => set
                .SetProperty(order => order.ContactName, (string?)null)
                .SetProperty(order => order.ContactPhone, (string?)null)
                .SetProperty(order => order.NoticeReason, (string?)null)
                .SetProperty(order => order.Version, order => order.Version + 1),
            cancellationToken);
    }

    /// <summary>The matches the customer has a basket for, run out or not, in the order they are locked in.</summary>
    private async Task<List<Guid>> BasketsOfAsync(Guid userId, CancellationToken cancellationToken) =>
        [.. (await db.SeatHolds.Where(hold => hold.UserId == userId).Select(hold => hold.MatchId).ToListAsync(cancellationToken)).Order()];

    /// <summary>Unpaid and confirmed orders of matches that have not started.</summary>
    private IQueryable<TicketOrder> Upcoming(Guid userId, DateTimeOffset now) => db.TicketOrders.Where(order =>
        order.UserId == userId && order.Match.KickoffAt > now
        && (order.Status == OrderStatuses.Confirmed
            || (order.Status == OrderStatuses.PendingPayment && order.PaymentDueAt > now)));

    private static CancelDecision Decide(TicketOrder order, DateTimeOffset now) => TicketingRules.CustomerCancel(
        TicketingRules.EffectiveStatus(order.Status, order.PaymentDueAt, now),
        TicketingRules.CancelDeadline(order.Match.KickoffAt, order.CancelUntilHoursBefore),
        order.AwaitsAnswerAt(order.Match.KickoffAt, now),
        order.Tickets.Any(ticket => ticket.Status == TicketStatuses.Used),
        now);

    private async Task TouchAsync(IEnumerable<Guid> matchIds, CancellationToken cancellationToken)
    {
        foreach (var matchId in matchIds.Distinct().Order())
        {
            await ledger.TouchAsync(matchId, cancellationToken);
        }
    }
}

/// <summary>The ticket orders in the customer file of the panel.</summary>
internal sealed class TicketCustomerFile(PlatformDbContext db, OrdersPanelService orders, TimeProvider time) : ICustomerFileSource
{
    public string Section => "ticketOrders";

    public async Task<IReadOnlyList<object>> ListAsync(Guid userId, CancellationToken cancellationToken) =>
        await orders.OfCustomerAsync(userId, cancellationToken);

    public async Task<IReadOnlyDictionary<Guid, CustomerActivity>> SummarizeAsync(
        IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken)
    {
        var now = time.Now();
        var rows = await db.TicketOrders
            .Where(order => userIds.Contains(order.UserId))
            .GroupBy(order => order.UserId)
            .Select(group => new
            {
                group.Key,
                Bookings = group.Count(order => order.ConfirmedAt != null
                    || (order.Status == OrderStatuses.PendingPayment && order.PaymentDueAt > now)),
                Created = group.Max(order => (DateTimeOffset?)order.CreatedAt),
                Confirmed = group.Max(order => order.ConfirmedAt),
                Cancelled = group.Max(order => order.CancelledAt),
            })
            .ToListAsync(cancellationToken);
        return rows.ToDictionary(
            row => row.Key, row => new CustomerActivity(row.Bookings, new[] { row.Created, row.Confirmed, row.Cancelled }.Max()));
    }
}
