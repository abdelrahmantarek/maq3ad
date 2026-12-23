using Maq3ad.Platform.Api.Errors;

namespace Maq3ad.Platform.Api.Payments;

/// <summary>
/// Something that can be paid for: ticket orders and pitch bookings. Implemented once per kind and
/// registered as a scoped <see cref="IPaymentSubject"/>.
/// </summary>
public interface IPaymentSubject
{
    /// <summary>One of <see cref="PaymentSubjectKinds"/>.</summary>
    string Kind { get; }

    /// <summary>
    /// Confirms the subject because its payment succeeded. Runs inside the payment's transaction and
    /// before the payment is marked: lock or conditionally update your row first (the order is always
    /// subject, then payment), then change it. When it can no longer be paid return
    /// <see cref="PaymentErrors.Expired"/> or <see cref="PaymentErrors.NotPending"/>: everything is
    /// rolled back and the payment stays as it was.
    /// </summary>
    Task<Result<PaymentSubjectState>> ConfirmPaidAsync(Payment payment, CancellationToken cancellationToken);

    /// <summary>The subject's current state, for answers that change nothing (a decline, a repeated call).</summary>
    Task<PaymentSubjectState> DescribeAsync(Guid subjectId, CancellationToken cancellationToken);
}

/// <param name="Kind">One of <see cref="PaymentSubjectKinds"/>.</param>
/// <param name="Id">The order or booking.</param>
/// <param name="Status">Its status after the call.</param>
public sealed record PaymentSubjectState(string Kind, Guid Id, string Status);
