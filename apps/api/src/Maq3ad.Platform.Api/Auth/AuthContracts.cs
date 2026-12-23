using System.ComponentModel.DataAnnotations;

namespace Maq3ad.Platform.Api.Auth;

/// <summary>The signed-in customer (the contract's <c>User</c>).</summary>
public sealed record UserInfo(
    Guid Id,
    string Kind,
    string? Name,
    string? Email,
    bool EmailVerified,
    string? Phone,
    string Locale,
    bool MarketingConsent,
    DateTimeOffset CreatedAt)
{
    public static UserInfo From(AppUser user) => new(
        user.Id, user.Kind, user.Name, user.Email, user.EmailConfirmed, user.PhoneNumber, user.Locale,
        user.MarketingConsent, user.CreatedAt);
}

public sealed record UserResponse(UserInfo User);

public sealed record LegalInfo(string TermsVersion, string DataCountry, bool TransferConsentRequired);

public sealed record SessionInfo(UserInfo? User, bool Demo, LegalInfo Legal, DateTimeOffset ServerTime);

/// <summary>
/// What the customer ticked: the terms (with the cancellation policy and being 18 or older) and,
/// where it is required, storing the data in another country.
/// </summary>
public sealed record Acceptance(bool Terms, [StringLength(32)] string TermsVersion, bool? DataTransfer = null);
