using System.ComponentModel.DataAnnotations;

namespace Maq3ad.Platform.Api.Common;

/// <summary>Catalogue text in both languages; the client picks.</summary>
public sealed record Localized(string Ar, string En)
{
    public string In(string language) => language == Http.Languages.English ? En : Ar;
}

/// <summary>Who the staff may contact about a booking.</summary>
public sealed record Contact([StringLength(80)] string Name, [StringLength(24)] string Phone);

/// <summary>What a booking costs, in the smallest currency unit.</summary>
public sealed record Pricing(long SubtotalMinor, long FeesMinor, long TotalMinor, string Currency)
{
    public static Pricing Of(long subtotalMinor, long feesMinor) =>
        new(subtotalMinor, feesMinor, subtotalMinor + feesMinor, Money.Currency);
}

/// <summary>Something staff did that the customer must be told about on the site.</summary>
public sealed record ChangeNotice(string Kind, string Reason, DateTimeOffset At, DateTimeOffset? PreviousStartsAt, bool NeedsAnswer);

public static class ChangeNoticeKinds
{
    public const string Moved = "moved";
    public const string CancelledByStaff = "cancelledByStaff";
    public const string MatchRescheduled = "matchRescheduled";
    public const string MatchCancelled = "matchCancelled";

    /// <summary>Length of the longest kind, for the column.</summary>
    public const int MaxLength = 24;
}

public static class Money
{
    public const string Currency = "EGP";

    /// <summary>The service fee of one seat or slot: <c>round(price × rate)</c>, halves away from zero.</summary>
    public static long Fee(long priceMinor, decimal ratePercent) =>
        (long)Math.Round(priceMinor * ratePercent / 100m, 0, MidpointRounding.AwayFromZero);
}
