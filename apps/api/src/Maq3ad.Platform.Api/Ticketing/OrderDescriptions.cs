using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Matches;
using Maq3ad.Platform.Api.Payments;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Ticketing;

/// <summary>Turns stored orders into what their owner sees at this moment.</summary>
public sealed class OrderDescriptions(
    PlatformDbContext db, MatchesService matches, PaymentsService payments, TimeProvider time)
{
    /// <summary>An order with its seats and tickets. Read-only.</summary>
    public IQueryable<TicketOrder> Orders => db.TicketOrders.AsNoTracking()
        .Include(order => order.Seats)
        .Include(order => order.Tickets)
        .AsSplitQuery();

    /// <summary>The order as its owner sees it, or null when this user has no such order.</summary>
    public async Task<TicketOrderInfo?> FindAsync(Guid userId, Guid orderId, CancellationToken cancellationToken)
    {
        var order = await Orders.SingleOrDefaultAsync(row => row.Id == orderId && row.UserId == userId, cancellationToken);
        return order is null ? null : (await DescribeAsync([order], cancellationToken))[0];
    }

    public async Task<IReadOnlyList<TicketOrderInfo>> DescribeAsync(
        IReadOnlyList<TicketOrder> orders, CancellationToken cancellationToken)
    {
        var summaries = await matches.SummariesAsync([.. orders.Select(order => order.MatchId).Distinct()], cancellationToken);
        var paid = await payments.FindAsync(PaymentSubjectKinds.Tickets, [.. orders.Select(order => order.Id)], cancellationToken);
        var now = time.Now();
        return [.. orders.Select(order => Describe(order, summaries[order.MatchId], paid.GetValueOrDefault(order.Id), now))];
    }

    /// <summary>
    /// The payment to show: one that belongs to an expired order can no longer be paid, whatever its
    /// row still says.
    /// </summary>
    public static PaymentInfo? PaymentOf(PaymentInfo? payment, string effectiveStatus) =>
        payment is { Status: PaymentStatuses.Pending } && effectiveStatus == OrderStatuses.Expired
            ? payment with { Status = PaymentStatuses.Cancelled }
            : payment;

    public static IReadOnlyList<TicketInfo> TicketsOf(TicketOrder order)
    {
        var lines = order.Seats.ToDictionary(seat => seat.Seat, SeatLine.From);
        return
        [
            .. order.Tickets.OrderBy(ticket => ticket.Seat).Select(ticket =>
                new TicketInfo(ticket.Id, ticket.Code, lines[ticket.Seat], ticket.Status, ticket.UsedAt)),
        ];
    }

    private static TicketOrderInfo Describe(TicketOrder order, MatchSummary match, PaymentInfo? payment, DateTimeOffset now)
    {
        var status = TicketingRules.EffectiveStatus(order.Status, order.PaymentDueAt, now);
        var deadline = TicketingRules.CancelDeadline(match.KickoffAt, order.CancelUntilHoursBefore);
        var decision = TicketingRules.CustomerCancel(
            status, deadline, order.AwaitsAnswerAt(match.KickoffAt, now), order.Tickets.Any(ticket => ticket.Status == TicketStatuses.Used), now);
        return new TicketOrderInfo
        {
            Id = order.Id,
            Code = order.Code,
            Status = status,
            Match = match,
            Seats = [.. order.Seats.OrderBy(seat => seat.Seat).Select(SeatLine.From)],
            Pricing = Pricing.Of(order.SubtotalMinor, order.FeesMinor),
            Contact = new Contact(order.ContactName ?? "", order.ContactPhone ?? ""),
            Payment = PaymentOf(payment, status),
            PaymentDueAt = status == OrderStatuses.PendingPayment ? order.PaymentDueAt : null,
            Tickets = TicketsOf(order),
            CancelDeadlineAt = deadline,
            CanCancel = decision == CancelDecision.Allowed,
            RefundableMinor = TicketingRules.Refundable(status, order.TotalMinor, decision),
            RefundedMinor = order.RefundedMinor,
            ChangeNotice = order.NoticeFor(match.KickoffAt, now),
            TermsVersion = order.TermsVersion,
            CreatedAt = order.CreatedAt,
            ConfirmedAt = order.ConfirmedAt,
            CancelledAt = order.CancelledAt,
            Version = order.Version,
            ServerTime = now,
        };
    }
}
