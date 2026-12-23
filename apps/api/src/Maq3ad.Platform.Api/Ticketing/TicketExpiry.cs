using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Ticketing;

/// <summary>
/// Tidies up after deadlines: ends unpaid orders and removes the claims of holds that ran out. Both
/// already count as gone from their deadline on, so nothing depends on how soon this runs.
/// </summary>
internal sealed class TicketExpiry(PlatformDbContext db, OrderLifecycle lifecycle, SeatLedger ledger) : IExpiring
{
    private const int BatchSize = 200;

    /// <summary>
    /// A hold is remembered for a while after it ran out, so that a customer who comes back late is
    /// told that their time was up and not that they never picked a seat.
    /// </summary>
    private static readonly TimeSpan RememberHolds = TimeSpan.FromHours(24);

    public async Task<int> ExpireAsync(DateTimeOffset now, CancellationToken cancellationToken)
    {
        var expired = 0;
        var due = await db.TicketOrders.AsNoTracking()
            .Where(order => order.Status == OrderStatuses.PendingPayment && order.PaymentDueAt <= now)
            .OrderBy(order => order.PaymentDueAt)
            .Select(order => order.Id)
            .Take(BatchSize)
            .ToListAsync(cancellationToken);
        foreach (var orderId in due)
        {
            expired += await ExpireOrderAsync(orderId, now, cancellationToken) ? 1 : 0;
        }

        // What is left without an order are held seats; the claims of late orders went with them.
        var matches = await db.SeatClaims
            .Where(claim => claim.ExpiresAt <= now && claim.OrderId == null)
            .Select(claim => claim.MatchId)
            .Distinct()
            .ToListAsync(cancellationToken);
        foreach (var matchId in matches)
        {
            expired += await ReleaseHoldsAsync(matchId, now, cancellationToken);
        }

        var forgetBefore = now - RememberHolds;
        await db.SeatHolds.Where(hold => hold.ExpiresAt <= forgetBefore).ExecuteDeleteAsync(cancellationToken);
        return expired;
    }

    private async Task<bool> ExpireOrderAsync(Guid orderId, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var done = await db.ChangeSeatsAsync<bool>(async token =>
        {
            var order = await lifecycle.LockAsync(orderId, token);

            // Paid or cancelled between the query and the lock: nothing left to do.
            if (order is not { Status: OrderStatuses.PendingPayment } || order.PaymentDueAt > now)
            {
                return false;
            }

            await lifecycle.ExpireAsync(order, token);
            await ledger.TouchAsync(order.MatchId, token);
            return true;
        }, cancellationToken);
        db.ChangeTracker.Clear();
        return !done.Failed && done.Value;
    }

    private async Task<int> ReleaseHoldsAsync(Guid matchId, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var released = await db.ChangeSeatsAsync<int>(async token =>
        {
            var seats = await ledger.ReleaseExpiredHoldsAsync(matchId, now, token);
            if (seats > 0)
            {
                await ledger.TouchAsync(matchId, token);
            }

            return seats;
        }, cancellationToken);
        return released.Failed ? 0 : released.Value;
    }
}
