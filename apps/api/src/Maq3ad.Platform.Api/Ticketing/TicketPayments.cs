using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Payments;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Ticketing;

/// <summary>What a payment for tickets does: a success confirms the order in the same transaction.</summary>
internal sealed class TicketPayments(
    PlatformDbContext db, OrderLifecycle lifecycle, SeatLedger ledger, TimeProvider time) : IPaymentSubject
{
    public string Kind => PaymentSubjectKinds.Tickets;

    public async Task<Result<PaymentSubjectState>> ConfirmPaidAsync(Payment payment, CancellationToken cancellationToken)
    {
        var order = await lifecycle.LockAsync(payment.SubjectId, cancellationToken)
            ?? throw new InvalidOperationException($"Payment {payment.Id} belongs to no order.");
        var confirmed = await lifecycle.ConfirmAsync(order, cancellationToken);
        if (confirmed.Failed)
        {
            return confirmed.Error;
        }

        await ledger.TouchAsync(order.MatchId, cancellationToken);
        return new PaymentSubjectState(Kind, order.Id, order.Status);
    }

    public async Task<PaymentSubjectState> DescribeAsync(Guid subjectId, CancellationToken cancellationToken)
    {
        var order = await db.TicketOrders.AsNoTracking()
            .Where(row => row.Id == subjectId)
            .Select(row => new { row.Status, row.PaymentDueAt })
            .SingleAsync(cancellationToken);
        return new PaymentSubjectState(
            Kind, subjectId, TicketingRules.EffectiveStatus(order.Status, order.PaymentDueAt, time.GetUtcNow()));
    }
}
