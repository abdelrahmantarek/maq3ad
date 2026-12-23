using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;

namespace Maq3ad.Platform.Api.Payments;

/// <summary>
/// The payment of one order or booking. There is no real provider and there are no card details
/// anywhere (AC-8): <c>demo</c> stands in for a provider, <c>onSite</c> is money taken at the desk.
/// </summary>
public sealed class Payment : IVersioned
{
    public required Guid Id { get; init; }

    /// <summary>One of <see cref="PaymentProviders"/>.</summary>
    public required string Provider { get; init; }

    /// <summary>One of <see cref="PaymentSubjectKinds"/>.</summary>
    public required string SubjectKind { get; init; }

    public required Guid SubjectId { get; init; }

    /// <summary>The customer who pays; null for a walk-in at the desk.</summary>
    public Guid? CustomerId { get; set; }

    /// <summary>One of <see cref="PaymentStatuses"/>.</summary>
    public required string Status { get; set; }

    public required long AmountMinor { get; init; }

    public string Currency { get; init; } = Money.Currency;

    /// <summary>How often the customer tried, declined attempts included.</summary>
    public int Attempts { get; set; }

    /// <summary>After this instant the payment can no longer succeed.</summary>
    public DateTimeOffset? DueAt { get; init; }

    public required DateTimeOffset CreatedAt { get; init; }

    public DateTimeOffset? SucceededAt { get; set; }

    public DateTimeOffset? RefundedAt { get; set; }

    public DateTimeOffset? CancelledAt { get; set; }

    public int Version { get; set; }

    public PaymentInfo ToInfo() => new(Id, Provider, Status, AmountMinor, Currency, Attempts);
}

public static class PaymentProviders
{
    public const string Demo = "demo";
    public const string OnSite = "onSite";
}

public static class PaymentStatuses
{
    public const string Pending = "pending";
    public const string Succeeded = "succeeded";
    public const string Refunded = "refunded";
    public const string Cancelled = "cancelled";
}

public static class PaymentSubjectKinds
{
    public const string Tickets = "tickets";
    public const string Pitch = "pitch";
}
