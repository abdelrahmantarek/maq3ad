using System.Globalization;
using Maq3ad.Platform.Api.Common;

namespace Maq3ad.Platform.Api.Ticketing;

public static class OrderStatuses
{
    public const string PendingPayment = "pendingPayment";
    public const string Confirmed = "confirmed";
    public const string Cancelled = "cancelled";
    public const string Expired = "expired";

    public static readonly IReadOnlyList<string> All = [PendingPayment, Confirmed, Cancelled, Expired];

    /// <summary>The state machine of an order. Everything that is not listed is refused.</summary>
    public static bool CanMove(string? from, string to) => (from, to) switch
    {
        (null, PendingPayment) => true,
        (PendingPayment, Confirmed or Cancelled or Expired) => true,
        (Confirmed, Cancelled) => true,
        _ => false,
    };
}

public static class TicketStatuses
{
    public const string Valid = "valid";
    public const string Used = "used";
    public const string Cancelled = "cancelled";
}

public static class CheckInResults
{
    public const string Admitted = "admitted";
    public const string AlreadyUsed = "alreadyUsed";
    public const string Cancelled = "cancelled";
    public const string WrongMatch = "wrongMatch";
    public const string NotYetOpen = "notYetOpen";
    public const string Invalid = "invalid";
}

public enum CancelDecision
{
    Allowed,
    WindowClosed,
    NotCancellable,
}

/// <summary>Pure rules of holds, orders and the gate.</summary>
public static class TicketingRules
{
    /// <summary>Longest reason a customer or a member of staff can give for a change.</summary>
    public const int ReasonMaxLength = 200;

    public static DateTimeOffset CancelDeadline(DateTimeOffset kickoffAt, int cancelUntilHoursBefore) =>
        kickoffAt.AddHours(-cancelUntilHoursBefore);

    /// <summary>Whether cancelling will still be possible once the order is paid.</summary>
    public static bool IsBeforeDeadline(DateTimeOffset cancelDeadlineAt, DateTimeOffset now) => now < cancelDeadlineAt;

    /// <summary>
    /// The status a reader should see: an order whose payment deadline has passed is expired, even
    /// in the seconds before the worker writes it down.
    /// </summary>
    public static string EffectiveStatus(string status, DateTimeOffset? paymentDueAt, DateTimeOffset now) =>
        status == OrderStatuses.PendingPayment && paymentDueAt <= now ? OrderStatuses.Expired : status;

    /// <summary>
    /// Whether a new date still waits for the customer's answer. The choice between keeping the order
    /// and a full refund ends when the match starts at that date: whoever said nothing keeps the order.
    /// </summary>
    public static bool AwaitsAnswer(bool needsAnswer, string effectiveStatus, DateTimeOffset kickoffAt, DateTimeOffset now) =>
        needsAnswer && now < kickoffAt && effectiveStatus is OrderStatuses.Confirmed or OrderStatuses.PendingPayment;

    /// <summary>
    /// Customers cancel an unpaid order whenever they like, and a paid one until its deadline or for
    /// as long as a change made by staff waits for their answer. A ticket that was used at the gate
    /// ends both: walking in is accepting the match as it is.
    /// </summary>
    public static CancelDecision CustomerCancel(
        string effectiveStatus, DateTimeOffset cancelDeadlineAt, bool awaitsAnswer, bool anyTicketUsed, DateTimeOffset now) =>
        effectiveStatus switch
        {
            OrderStatuses.PendingPayment => CancelDecision.Allowed,
            OrderStatuses.Confirmed when anyTicketUsed => CancelDecision.NotCancellable,
            OrderStatuses.Confirmed when awaitsAnswer || IsBeforeDeadline(cancelDeadlineAt, now) => CancelDecision.Allowed,
            OrderStatuses.Confirmed => CancelDecision.WindowClosed,
            _ => CancelDecision.NotCancellable,
        };

    /// <summary>A cancelled paid order always gives back everything, the service fee included.</summary>
    public static long Refundable(string effectiveStatus, long totalMinor, CancelDecision decision) =>
        effectiveStatus == OrderStatuses.Confirmed && decision == CancelDecision.Allowed ? totalMinor : 0;

    public static DateTimeOffset GatesOpenAt(DateTimeOffset kickoffAt, int gatesOpenHoursBefore) =>
        kickoffAt.AddHours(-gatesOpenHoursBefore);

    /// <summary>
    /// What happens when a ticket is shown at the gate. The first reason to refuse wins, so a
    /// cancelled ticket is reported as cancelled at whichever match it is shown.
    /// </summary>
    public static string CheckIn(
        string ticketStatus, bool sameMatch, DateTimeOffset gatesOpenAt, DateTimeOffset matchEndsAt, DateTimeOffset now) =>
        ticketStatus switch
        {
            TicketStatuses.Cancelled => CheckInResults.Cancelled,
            _ when !sameMatch => CheckInResults.WrongMatch,
            TicketStatuses.Used => CheckInResults.AlreadyUsed,
            _ when now < gatesOpenAt => CheckInResults.NotYetOpen,
            _ when now >= matchEndsAt => CheckInResults.Invalid,
            _ => CheckInResults.Admitted,
        };

    /// <summary>An amount for staff to read in the audit log: <c>3150.00 EGP</c>.</summary>
    public static string AmountText(long minor) =>
        string.Create(CultureInfo.InvariantCulture, $"{minor / 100m:0.00} {Money.Currency}");

    /// <summary>Whether a customer may have <paramref name="wanted"/> seats on top of the ones already ordered.</summary>
    public static bool FitsLimit(int wanted, int owned, int max) => wanted + owned <= max;

    /// <summary>
    /// The single deadline of a basket: set by its first seat and kept until the basket is empty or
    /// has run out, whatever is added or removed in between.
    /// </summary>
    public static DateTimeOffset HoldDeadline(DateTimeOffset? current, DateTimeOffset now, int holdMinutes) =>
        current is { } deadline && deadline > now ? deadline : now.AddMinutes(holdMinutes);
}
