using Maq3ad.Platform.Api.Errors;

namespace Maq3ad.Platform.Api.Payments;

public static class PaymentErrors
{
    public static readonly ErrorDef NotPending = new("payment_not_pending", 409,
        "هذه العملية لم تعد بانتظار الدفع.",
        "This is no longer waiting for a payment.");

    public static readonly ErrorDef Expired = new("payment_expired", 409,
        "انتهت مهلة الدفع. ابدأ الحجز من جديد.",
        "The time to pay has run out. Please start the booking again.");
}
