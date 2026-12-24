using System.Diagnostics.CodeAnalysis;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Matches;
using Maq3ad.Platform.Api.Payments;

namespace Maq3ad.Platform.Api.Ticketing;

/// <param name="Taken">Base64 of a <see cref="SeatBitmap"/>.</param>
public sealed record SeatMapState(
    Guid MatchId, string LayoutVersion, int SeatCount, long Revision, string Taken, MySeats Mine, DateTimeOffset ServerTime);

/// <param name="Booked">Seats in the reader's orders, paid or awaiting payment.</param>
public sealed record MySeats(IReadOnlyList<int> Held, DateTimeOffset? HoldExpiresAt, IReadOnlyList<int> Booked)
{
    public static readonly MySeats None = new([], null, []);
}

public sealed record HoldRequest(IReadOnlyList<int>? Seats = null);

public sealed record SeatLine(
    int Seat, string Block, int Row, int Number, int CategoryId, long PriceMinor, long FeeMinor, long TotalMinor)
{
    public static SeatLine From(SeatPlace place, long priceMinor, long feeMinor) => new(
        place.Seat, place.Block, place.Row, place.Number, place.CategoryId, priceMinor, feeMinor, priceMinor + feeMinor);

    public static SeatLine From(OrderSeat seat) => new(
        seat.Seat, seat.Block, seat.Row, seat.Number, seat.CategoryId, seat.PriceMinor, seat.FeeMinor,
        seat.PriceMinor + seat.FeeMinor);
}

public sealed record TicketHold(
    Guid MatchId,
    IReadOnlyList<SeatLine> Seats,
    DateTimeOffset ExpiresAt,
    Pricing Pricing,
    DateTimeOffset CancelDeadlineAt,
    bool CancellableAfterPayment,
    DateTimeOffset ServerTime);

/// <param name="Seats">The seats of the summary the customer was looking at, in any order.</param>
/// <param name="TotalMinor">
/// The amount on the button that was pressed. It is compared with the server's own and never charged.
/// </param>
public sealed record CreateOrderRequest(
    Guid? MatchId = null,
    string? RequestId = null,
    IReadOnlyList<int>? Seats = null,
    long? TotalMinor = null,
    Contact? Contact = null,
    Acceptance? Acceptance = null);

public sealed record CancelOrderRequest(string? RequestId = null, string? Reason = null);

/// <param name="RequestId">One per intent.</param>
/// <param name="Version">
/// The version of the order the customer was looking at. Optional; when it is sent, a second change
/// made in the meantime is not accepted unseen.
/// </param>
public sealed record AcceptChangeRequest(string? RequestId = null, int? Version = null);

public sealed record TicketInfo(Guid Id, string Code, SeatLine Seat, string Status, DateTimeOffset? UsedAt);

public sealed record TicketOrderInfo
{
    public required Guid Id { get; init; }

    public required string Code { get; init; }

    public required string Status { get; init; }

    public required MatchSummary Match { get; init; }

    public required IReadOnlyList<SeatLine> Seats { get; init; }

    public required Pricing Pricing { get; init; }

    public required Contact Contact { get; init; }

    public required PaymentInfo? Payment { get; init; }

    public required DateTimeOffset? PaymentDueAt { get; init; }

    public required IReadOnlyList<TicketInfo> Tickets { get; init; }

    public required DateTimeOffset CancelDeadlineAt { get; init; }

    public required bool CanCancel { get; init; }

    public required long RefundableMinor { get; init; }

    public required long? RefundedMinor { get; init; }

    public required ChangeNotice? ChangeNotice { get; init; }

    public required string TermsVersion { get; init; }

    public required DateTimeOffset CreatedAt { get; init; }

    public required DateTimeOffset? ConfirmedAt { get; init; }

    public required DateTimeOffset? CancelledAt { get; init; }

    public required int Version { get; init; }

    public required DateTimeOffset ServerTime { get; init; }
}
