using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Payments;

namespace Maq3ad.Platform.Api.Ticketing;

public sealed record OrderMatch(Guid Id, string Slug, Localized Title, DateTimeOffset KickoffAt);

/// <summary>An order in the panel's lists. It has no customer any more once their account was erased.</summary>
public record PanelTicketOrder(
    Guid Id,
    string Code,
    string Status,
    OrderMatch Match,
    int Seats,
    long TotalMinor,
    PanelCustomerRef? Customer,
    DateTimeOffset CreatedAt,
    int Version);

public sealed record PanelTicketOrderDetail : PanelTicketOrder
{
    public PanelTicketOrderDetail(PanelTicketOrder order)
        : base(order)
    {
    }

    public required IReadOnlyList<SeatLine> SeatLines { get; init; }

    public required Pricing Pricing { get; init; }

    public required PaymentInfo? Payment { get; init; }

    /// <summary>What staff would give back by cancelling now.</summary>
    public required long RefundableMinor { get; init; }

    public required long? RefundedMinor { get; init; }

    public required IReadOnlyList<TicketInfo> Tickets { get; init; }

    /// <summary>Tickets that let somebody in, also after the order was cancelled.</summary>
    public required int UsedTickets { get; init; }

    public required IReadOnlyList<OrderHistoryEntry> History { get; init; }
}

/// <param name="ActorName">The member of staff; customers and the system are not named.</param>
public sealed record OrderHistoryEntry(
    DateTimeOffset At, string? From, string To, string Actor, string? ActorName, string? Reason);

public sealed record OrderSearch(
    string? Q = null, IReadOnlyList<string>? Status = null, Guid? MatchId = null, int? Page = null, int? PageSize = null);

/// <param name="AcknowledgeUsed">Whoever cancels knows that tickets of the order were used at the gate.</param>
public sealed record StaffCancelOrderRequest(
    string? Reason = null, int? Version = null, string? RequestId = null, bool? AcknowledgeUsed = null);

/// <summary>The contact of an order as its customer says it should be.</summary>
public sealed record CorrectContactRequest(string? Name = null, string? Phone = null, int? Version = null);

public sealed record RevealedPhone(string Phone);

/// <param name="Code">A ticket's reference, or the content of its QR code.</param>
/// <param name="MatchId">The match this gate is open for.</param>
public sealed record CheckInRequest(string? Code = null, Guid? MatchId = null);

/// <param name="Result">One of <see cref="CheckInResults"/>.</param>
/// <param name="Ticket">Null when the code belongs to no ticket.</param>
public sealed record CheckInOutcome(string Result, GateTicket? Ticket, DateTimeOffset? UsedAt);

/// <summary>What the gate gets to see: the seat and the match, and nothing about the person.</summary>
public sealed record GateTicket(
    string Code, string Block, int Row, int Number, Localized Category, Localized Match, DateTimeOffset KickoffAt);

/// <param name="Admitted">Tickets that let somebody in. Cancelling the order afterwards does not take them back.</param>
/// <param name="Total">Those, and the tickets that still can.</param>
public sealed record CheckInStats(int Admitted, int Total);
