using System.ComponentModel.DataAnnotations;
using System.Globalization;
using Maq3ad.Platform.Api.Errors;
using Microsoft.AspNetCore.Identity;

namespace Maq3ad.Platform.Api.Common;

/// <summary>Catalogue text in both languages; the client picks.</summary>
public sealed record Localized(string Ar, string En)
{
    public string In(string language) => language == Http.Languages.English ? En : Ar;
}

/// <summary>Who the staff may contact about a booking.</summary>
public sealed record Contact(
    [StringLength(80)] [property: PersonalData] string Name,
    [StringLength(24)] [property: PersonalData] string Phone)
{
    /// <summary>
    /// The contact as it may be stored: a trimmed name and the phone in E.164. Pass the result through
    /// <see cref="Demo.IDemoMode.Contact"/> before saving it.
    /// </summary>
    public static Result<Contact> Clean(Contact? contact, string field = "contact")
    {
        var phone = Phones.Normalize(contact?.Phone);
        var checks = new InputChecks()
            .Text(contact?.Name, $"{field}.name", 80)
            .That(phone is not null, $"{field}.phone", FieldErrors.InvalidPhone);
        return checks.Failed(out var error) ? error : new Contact(contact!.Name.Trim(), phone!);
    }
}

/// <summary>A customer in the panel's lists; the id is null for a walk-in at the desk.</summary>
public sealed record PanelCustomerRef(Guid? Id, string Name, string PhoneMasked)
{
    public static PanelCustomerRef From(Guid? id, Contact contact) => new(id, contact.Name, Phones.Mask(contact.Phone));
}

/// <summary>Who changed something, in the history of an order or booking.</summary>
public static class Actors
{
    public const string Customer = "customer";
    public const string Staff = "staff";
    public const string System = "system";
}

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
    public const string Currency = "SAR";

    /// <summary>The service fee of one seat or slot: <c>round(price × rate)</c>, halves away from zero.</summary>
    public static long Fee(long priceMinor, decimal ratePercent) =>
        (long)Math.Round(priceMinor * ratePercent / 100m, 0, MidpointRounding.AwayFromZero);

    /// <summary>An amount for staff to read in the audit log: <c>3150.00 SAR</c>.</summary>
    public static string Text(long minor) => string.Create(CultureInfo.InvariantCulture, $"{minor / 100m:0.00} {Currency}");
}
