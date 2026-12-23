using System.ComponentModel.DataAnnotations;
using Maq3ad.Platform.Api.Common;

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

public sealed record RegisterRequest(
    string Name,
    string Email,
    string Password,
    string Locale,
    Acceptance Acceptance,
    string? Phone = null,
    bool MarketingConsent = false);

public sealed record LoginRequest(string Email, string Password);

public sealed record ForgotPasswordRequest(string Email);

public sealed record ResetPasswordRequest(Guid UserId, string Token, string NewPassword);

public sealed record VerifyEmailRequest(Guid UserId, string Token);

public sealed record UpdateProfileRequest(
    Optional<string?> Name = default,
    Optional<string?> Phone = default,
    Optional<string?> Locale = default,
    Optional<bool?> MarketingConsent = default);

public sealed record ChangePasswordRequest(string CurrentPassword, string NewPassword);

public sealed record DeleteAccountRequest(string Confirm, string? Password = null);
