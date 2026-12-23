using Maq3ad.Platform.Api.Common;

namespace Maq3ad.Platform.Api.Ticketing;

/// <summary>What staff did to an order, as its owner is told about it.</summary>
public static class OrderNotices
{
    /// <summary>
    /// The notice after a match moved. A customer who never answered an earlier move is still
    /// comparing with the date they agreed to, so that date is kept; and when the match returns to
    /// it, there is nothing left to answer.
    /// </summary>
    public static ChangeNotice? Rescheduled(
        ChangeNotice? current, DateTimeOffset previousKickoffAt, DateTimeOffset newKickoffAt, string reason, DateTimeOffset now)
    {
        var agreed = current is { Kind: ChangeNoticeKinds.MatchRescheduled, NeedsAnswer: true, PreviousStartsAt: { } first }
            ? first
            : previousKickoffAt;
        return agreed == newKickoffAt
            ? null
            : new ChangeNotice(ChangeNoticeKinds.MatchRescheduled, reason, now, agreed, NeedsAnswer: true);
    }

    public static ChangeNotice CancelledByStaff(string reason, DateTimeOffset now) =>
        new(ChangeNoticeKinds.CancelledByStaff, reason, now, PreviousStartsAt: null, NeedsAnswer: false);

    public static ChangeNotice MatchCancelled(string reason, DateTimeOffset now) =>
        new(ChangeNoticeKinds.MatchCancelled, reason, now, PreviousStartsAt: null, NeedsAnswer: false);
}
