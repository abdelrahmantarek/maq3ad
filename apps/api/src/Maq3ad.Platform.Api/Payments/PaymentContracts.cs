namespace Maq3ad.Platform.Api.Payments;

/// <summary>What clients see of a payment.</summary>
public sealed record PaymentInfo(Guid Id, string Provider, string Status, long AmountMinor, string Currency, int Attempts);

public enum DemoOutcome
{
    Succeed,
    Decline,
}

public sealed record DemoPaymentRequest(DemoOutcome? Outcome, string RequestId);

public sealed record DemoPaymentResponse(PaymentInfo Payment, bool Declined, PaymentSubjectState Subject);
