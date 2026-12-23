using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Payments;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Ticketing;

/// <summary>Who moves an order, and why.</summary>
public sealed record OrderActor(string Kind, Guid? StaffId = null, string? Reason = null)
{
    public static readonly OrderActor System = new(Actors.System);

    public static OrderActor Customer(string? reason = null) => new(Actors.Customer, Reason: reason);

    public static OrderActor Staff(Guid staffId, string reason) => new(Actors.Staff, staffId, reason);
}

/// <summary>
/// The transitions of an order, whoever causes them. Works on an order that was locked with
/// <see cref="LockAsync"/> in the current transaction; the caller announces the seat change with
/// <see cref="SeatLedger.TouchAsync"/> at the end.
/// </summary>
public sealed class OrderLifecycle(PlatformDbContext db, SeatLedger ledger, PaymentsService payments, TimeProvider time)
{
    /// <summary>Locks the row, then reads it, so that what is read cannot change until the commit.</summary>
    public async Task<TicketOrder?> LockAsync(Guid orderId, CancellationToken cancellationToken)
    {
        await db.Database.ExecuteSqlAsync(
            $"""SELECT 1 FROM platform."TicketOrders" WHERE "Id" = {orderId} FOR UPDATE""", cancellationToken);
        return await Tracked().SingleOrDefaultAsync(order => order.Id == orderId, cancellationToken);
    }

    /// <summary>Locks every order of a match that is unpaid or confirmed, and returns their ids.</summary>
    public Task<List<Guid>> LockLiveOrdersAsync(Guid matchId, CancellationToken cancellationToken) =>
        db.Database.SqlQuery<Guid>(
            $"""
            SELECT "Id" AS "Value" FROM platform."TicketOrders"
            WHERE "MatchId" = {matchId} AND "Status" IN ({OrderStatuses.PendingPayment}, {OrderStatuses.Confirmed})
            ORDER BY "Id" FOR UPDATE
            """).ToListAsync(cancellationToken);

    /// <summary>
    /// The order was paid: its seats become permanent and its tickets are issued. Fails when the
    /// payment came too late, even if nobody had expired the order yet.
    /// </summary>
    public async Task<Result> ConfirmAsync(TicketOrder order, CancellationToken cancellationToken)
    {
        var now = time.Now();
        if (order.Status != OrderStatuses.PendingPayment)
        {
            return order.Status == OrderStatuses.Expired ? PaymentErrors.Expired : PaymentErrors.NotPending;
        }

        if (TicketingRules.EffectiveStatus(order.Status, order.PaymentDueAt, now) == OrderStatuses.Expired
            || await ledger.SellAsync(order.Id, now, cancellationToken) != order.Seats.Count)
        {
            return PaymentErrors.Expired;
        }

        Move(order, OrderStatuses.Confirmed, OrderActor.System, now);
        order.ConfirmedAt = now;
        foreach (var seat in order.Seats.OrderBy(seat => seat.Seat))
        {
            order.Tickets.Add(new Ticket
            {
                Id = Guid.NewGuid(),
                Code = ReferenceCodes.New(ReferenceCodes.Ticket),
                OrderId = order.Id,
                MatchId = order.MatchId,
                Seat = seat.Seat,
                Status = TicketStatuses.Valid,
            });
        }

        await db.SaveChangesAsync(cancellationToken);
        return Result.Ok;
    }

    /// <summary>
    /// Cancels the order: tickets void, seats free and, if it was paid, all of the money back.
    /// </summary>
    /// <param name="order">A locked order that is unpaid or confirmed.</param>
    /// <param name="actor">Who cancels it, and why.</param>
    /// <param name="notice">What the customer has to be told; null when they did it themselves.</param>
    /// <param name="cancellationToken">Cancels the call.</param>
    /// <param name="refund">
    /// False only when a customer has their account erased after the deadline for cancelling: the
    /// seats go back, the money does not.
    /// </param>
    public async Task CancelAsync(
        TicketOrder order, OrderActor actor, ChangeNotice? notice, CancellationToken cancellationToken, bool refund = true)
    {
        var now = time.Now();
        Move(order, OrderStatuses.Cancelled, actor, now);
        order.CancelledAt = now;
        order.Notice = notice ?? (order.Notice is { } known ? known with { NeedsAnswer = false } : null);
        foreach (var ticket in order.Tickets)
        {
            ticket.Status = TicketStatuses.Cancelled;
        }

        order.RefundedMinor = refund
            ? await payments.CloseAsync(PaymentSubjectKinds.Tickets, order.Id, cancellationToken)
            : 0;
        await db.SaveChangesAsync(cancellationToken);
        await ledger.ReleaseOrderAsync(order.Id, cancellationToken);
    }

    /// <summary>Ends an unpaid order whose payment deadline has passed.</summary>
    public async Task ExpireAsync(TicketOrder order, CancellationToken cancellationToken)
    {
        Move(order, OrderStatuses.Expired, OrderActor.System, time.Now());
        await payments.CloseAsync(PaymentSubjectKinds.Tickets, order.Id, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        await ledger.ReleaseOrderAsync(order.Id, cancellationToken);
    }

    /// <summary>The first entry of an order's history.</summary>
    public static OrderEvent Created(DateTimeOffset now) => new()
    {
        At = now,
        From = null,
        To = OrderStatuses.PendingPayment,
        Actor = Actors.Customer,
    };

    private static void Move(TicketOrder order, string to, OrderActor actor, DateTimeOffset now)
    {
        if (!OrderStatuses.CanMove(order.Status, to))
        {
            throw new InvalidOperationException($"Order {order.Code} cannot go from {order.Status} to {to}.");
        }

        order.History.Add(new OrderEvent
        {
            At = now,
            From = order.Status,
            To = to,
            Actor = actor.Kind,
            StaffId = actor.StaffId,
            Reason = actor.Reason,
        });
        order.Status = to;
    }

    private IQueryable<TicketOrder> Tracked() => db.TicketOrders
        .Include(order => order.Match)
        .Include(order => order.Seats)
        .Include(order => order.Tickets)
        .AsSplitQuery();
}
