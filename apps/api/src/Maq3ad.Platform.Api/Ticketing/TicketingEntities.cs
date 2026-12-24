using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Matches;
using Microsoft.AspNetCore.Identity;

namespace Maq3ad.Platform.Api.Ticketing;

/// <summary>
/// A seat of a match that somebody has. The primary key (match, seat) is what makes selling a seat
/// twice impossible; everything else only explains the claim:
/// <list type="bullet">
/// <item>held: a user, a deadline, no order;</item>
/// <item>awaiting payment: a user, an order and the payment deadline;</item>
/// <item>sold: no deadline any more.</item>
/// </list>
/// A claim whose deadline has passed is free for anyone to take over.
/// </summary>
public sealed class SeatClaim
{
    public required Guid MatchId { get; init; }

    public required int Seat { get; init; }

    public required int CategoryId { get; init; }

    public Guid? UserId { get; set; }

    public Guid? OrderId { get; set; }

    public DateTimeOffset? ExpiresAt { get; set; }

    /// <summary>The price the customer was shown when they took the seat, kept until they pay it.</summary>
    public required long PriceMinor { get; init; }

    public required long FeeMinor { get; init; }

    /// <summary>When the seat was taken; for a sold seat, when it was sold.</summary>
    public required DateTimeOffset ClaimedAt { get; set; }
}

/// <summary>
/// Grows with every change of a match's seats, inside the transaction that makes the change, so
/// that equal numbers mean equal seats.
/// </summary>
public sealed class SeatRevision
{
    public required Guid MatchId { get; init; }

    public long Revision { get; set; } = 1;
}

/// <summary>A customer's basket for one match, with its single deadline. Its seats are claims.</summary>
public sealed class SeatHold
{
    public required Guid MatchId { get; init; }

    public required Guid UserId { get; init; }

    /// <summary>Names the basket in lists; holds have no public reference.</summary>
    public required Guid Id { get; init; }

    public required DateTimeOffset CreatedAt { get; init; }

    public required DateTimeOffset ExpiresAt { get; init; }
}

public sealed class TicketOrder : IVersioned
{
    public const int ContactNameLength = 80;

    public required Guid Id { get; init; }

    public required string Code { get; init; }

    public required Guid MatchId { get; init; }

    public Match Match { get; init; } = null!;

    /// <summary>Changes only when a guest's bookings move to the member they turn out to be.</summary>
    public required Guid UserId { get; set; }

    /// <summary>One of <see cref="OrderStatuses"/>.</summary>
    public required string Status { get; set; }

    /// <summary>Null once the customer was erased; the order itself stays as an anonymous record.</summary>
    [PersonalData]
    public string? ContactName { get; set; }

    [PersonalData]
    public string? ContactPhone { get; set; }

    // What was agreed at purchase. None of it follows later changes of prices or policy.
    public required long SubtotalMinor { get; init; }

    public required long FeesMinor { get; init; }

    public required long TotalMinor { get; init; }

    public required decimal FeeRatePercent { get; init; }

    public required int CancelUntilHoursBefore { get; init; }

    public required string TermsVersion { get; init; }

    public DateTimeOffset? PaymentDueAt { get; set; }

    public long? RefundedMinor { get; set; }

    public required DateTimeOffset CreatedAt { get; init; }

    public DateTimeOffset? ConfirmedAt { get; set; }

    public DateTimeOffset? CancelledAt { get; set; }

    public string? NoticeKind { get; private set; }

    [PersonalData]
    public string? NoticeReason { get; private set; }

    public DateTimeOffset? NoticeAt { get; private set; }

    public DateTimeOffset? NoticePreviousStartsAt { get; private set; }

    public bool NoticeNeedsAnswer { get; private set; }

    public List<OrderSeat> Seats { get; } = [];

    public List<Ticket> Tickets { get; } = [];

    public List<OrderEvent> History { get; } = [];

    public int Version { get; set; } = 1;

    public ChangeNotice? Notice
    {
        get => NoticeKind is null
            ? null
            : new ChangeNotice(NoticeKind, NoticeReason ?? "", NoticeAt ?? CreatedAt, NoticePreviousStartsAt, NoticeNeedsAnswer);
        set
        {
            NoticeKind = value?.Kind;
            NoticeReason = value?.Reason;
            NoticeAt = value?.At;
            NoticePreviousStartsAt = value?.PreviousStartsAt;
            NoticeNeedsAnswer = value?.NeedsAnswer ?? false;
        }
    }

    /// <summary>
    /// Whether the customer can still answer a new date. <see cref="NoticeNeedsAnswer"/> only says that
    /// they have not: nothing is written down when the match starts.
    /// </summary>
    public bool AwaitsAnswerAt(DateTimeOffset kickoffAt, DateTimeOffset now) => TicketingRules.AwaitsAnswer(
        NoticeNeedsAnswer, TicketingRules.EffectiveStatus(Status, PaymentDueAt, now), kickoffAt, now);

    /// <summary>The notice as its owner sees it at this moment.</summary>
    public ChangeNotice? NoticeFor(DateTimeOffset kickoffAt, DateTimeOffset now) =>
        Notice is { } notice ? notice with { NeedsAnswer = AwaitsAnswerAt(kickoffAt, now) } : null;
}

/// <summary>One seat of an order as it was sold.</summary>
public sealed class OrderSeat
{
    public Guid OrderId { get; init; }

    public required int Seat { get; init; }

    public required string Block { get; init; }

    public required int Row { get; init; }

    public required int Number { get; init; }

    public required int CategoryId { get; init; }

    public required long PriceMinor { get; init; }

    public required long FeeMinor { get; init; }
}

public sealed class Ticket
{
    public required Guid Id { get; init; }

    public required string Code { get; init; }

    public Guid OrderId { get; init; }

    public TicketOrder Order { get; init; } = null!;

    public required Guid MatchId { get; init; }

    public required int Seat { get; init; }

    /// <summary>One of <see cref="TicketStatuses"/>.</summary>
    public required string Status { get; set; }

    public DateTimeOffset? UsedAt { get; set; }
}

/// <summary>One step in the life of an order. Rows are only ever added.</summary>
public sealed class OrderEvent
{
    public long Id { get; init; }

    public Guid OrderId { get; init; }

    public required DateTimeOffset At { get; init; }

    public string? From { get; init; }

    public required string To { get; init; }

    /// <summary>One of <see cref="Actors"/>.</summary>
    public required string Actor { get; init; }

    /// <summary>Set for staff only; a customer is the owner of the order.</summary>
    public Guid? StaffId { get; init; }

    [PersonalData]
    public string? Reason { get; set; }
}
