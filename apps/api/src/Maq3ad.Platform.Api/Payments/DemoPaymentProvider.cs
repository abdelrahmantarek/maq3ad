using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Payments;

/// <summary>The only provider: it moves no money and asks for no card.</summary>
public sealed class DemoPaymentProvider(
    PlatformDbContext db, TimeProvider time, IRequestLedger requests, IEnumerable<IPaymentSubject> subjects)
{
    /// <summary>
    /// The demo provider's verdict on a customer's own payment. Stands in for the verified callback of
    /// a real provider: success confirms the subject in the same transaction, a decline only counts.
    /// </summary>
    public Task<Result<DemoPaymentResponse>> PayAsync(
        Guid customerId, Guid paymentId, DemoPaymentRequest request, CancellationToken cancellationToken)
    {
        if (request.Outcome is not { } outcome)
        {
            return Task.FromResult<Result<DemoPaymentResponse>>(InputChecks.Fail("outcome", FieldErrors.Required));
        }

        return db.InTransactionAsync<DemoPaymentResponse>(async token =>
        {
            var payment = await db.Payments.AsNoTracking().SingleOrDefaultAsync(
                row => row.Id == paymentId && row.CustomerId == customerId && row.Provider == PaymentProviders.Demo, token);
            if (payment is null)
            {
                return CommonErrors.NotFound;
            }

            var subject = subjects.Single(candidate => candidate.Kind == payment.SubjectKind);
            var claim = await requests.ClaimAsync(
                customerId, "payment.demo", request.RequestId, RequestIds.Fingerprint(paymentId, outcome), paymentId, token);
            if (claim.Failed)
            {
                return claim.Error;
            }

            if (claim.Value.Replayed)
            {
                var current = await db.Payments.AsNoTracking().SingleAsync(row => row.Id == paymentId, token);
                return new DemoPaymentResponse(
                    current.ToInfo(), outcome == DemoOutcome.Decline, await subject.DescribeAsync(payment.SubjectId, token));
            }

            if (payment.Status != PaymentStatuses.Pending)
            {
                // Expiring cancels the payment; the customer should hear about the deadline, not the bookkeeping.
                return payment.Status == PaymentStatuses.Cancelled && payment.DueAt <= payment.CancelledAt
                    ? PaymentErrors.Expired
                    : PaymentErrors.NotPending;
            }

            var now = time.Now();
            if (payment.DueAt <= now)
            {
                return PaymentErrors.Expired;
            }

            return outcome == DemoOutcome.Succeed
                ? await SucceedAsync(payment, subject, now, token)
                : await DeclineAsync(payment, subject, token);
        }, cancellationToken);
    }

    private async Task<Result<DemoPaymentResponse>> SucceedAsync(
        Payment payment, IPaymentSubject subject, DateTimeOffset now, CancellationToken cancellationToken)
    {
        // Subject first, payment second: the same order in which cancelling and expiring lock them.
        var confirmed = await subject.ConfirmPaidAsync(payment, cancellationToken);
        if (confirmed.Failed)
        {
            return confirmed.Error;
        }

        var marked = await Pending(payment.Id).ExecuteUpdateAsync(set => set
            .SetProperty(row => row.Status, PaymentStatuses.Succeeded)
            .SetProperty(row => row.SucceededAt, now)
            .SetProperty(row => row.Attempts, row => row.Attempts + 1)
            .SetProperty(row => row.Version, row => row.Version + 1), cancellationToken);
        return marked == 1
            ? new DemoPaymentResponse(await ReadAsync(payment.Id, cancellationToken), false, confirmed.Value)
            : PaymentErrors.NotPending;
    }

    private async Task<Result<DemoPaymentResponse>> DeclineAsync(
        Payment payment, IPaymentSubject subject, CancellationToken cancellationToken)
    {
        var counted = await Pending(payment.Id).ExecuteUpdateAsync(set => set
            .SetProperty(row => row.Attempts, row => row.Attempts + 1)
            .SetProperty(row => row.Version, row => row.Version + 1), cancellationToken);
        return counted == 1
            ? new DemoPaymentResponse(
                await ReadAsync(payment.Id, cancellationToken), true, await subject.DescribeAsync(payment.SubjectId, cancellationToken))
            : PaymentErrors.NotPending;
    }

    private IQueryable<Payment> Pending(Guid id) =>
        db.Payments.Where(row => row.Id == id && row.Status == PaymentStatuses.Pending);

    private async Task<PaymentInfo> ReadAsync(Guid id, CancellationToken cancellationToken) =>
        (await db.Payments.AsNoTracking().SingleAsync(row => row.Id == id, cancellationToken)).ToInfo();
}
