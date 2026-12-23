namespace Maq3ad.Platform.Api.Ticketing;

public static class ChangeNoticeKinds
{
    public const string CancelledByStaff = "cancelledByStaff";
    public const string MatchRescheduled = "matchRescheduled";
    public const string MatchCancelled = "matchCancelled";
}

/// <summary>Something staff did to an order that its owner has to be told about.</summary>
public sealed record OrderChange(
    string Kind, string Reason, DateTimeOffset At, DateTimeOffset? PreviousStartsAt, bool NeedsAnswer)
{
    /// <summary>
    /// The notice after a match moved. A customer who never answered an earlier move is still
    /// comparing with the date they agreed to, so that date is kept; and when the match returns to
    /// it, there is nothing left to answer.
    /// </summary>
    public static OrderChange? Rescheduled(
        OrderChange? current, DateTimeOffset previousKickoffAt, DateTimeOffset newKickoffAt, string reason, DateTimeOffset now)
    {
        var agreed = current is { Kind: ChangeNoticeKinds.MatchRescheduled, NeedsAnswer: true, PreviousStartsAt: { } first }
            ? first
            : previousKickoffAt;
        return agreed == newKickoffAt
            ? null
            : new OrderChange(ChangeNoticeKinds.MatchRescheduled, reason, now, agreed, NeedsAnswer: true);
    }

    public static OrderChange CancelledByStaff(string reason, DateTimeOffset now) =>
        new(ChangeNoticeKinds.CancelledByStaff, reason, now, PreviousStartsAt: null, NeedsAnswer: false);

    public static OrderChange MatchCancelled(string reason, DateTimeOffset now) =>
        new(ChangeNoticeKinds.MatchCancelled, reason, now, PreviousStartsAt: null, NeedsAnswer: false);
}
