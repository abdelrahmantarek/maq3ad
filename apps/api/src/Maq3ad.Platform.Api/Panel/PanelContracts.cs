using System.ComponentModel.DataAnnotations;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;

namespace Maq3ad.Platform.Api.Panel;

/// <param name="Id">The account.</param>
/// <param name="Name">The name shown in the panel.</param>
/// <param name="Email">The address used to sign in.</param>
/// <param name="Role">One of <see cref="StaffRoles"/>.</param>
/// <param name="MustChangePassword">
/// True while the password is a temporary one: nothing but <c>auth/*</c> answers until it is replaced.
/// </param>
public sealed record PanelUser(Guid Id, string Name, string Email, string Role, bool MustChangePassword)
{
    public static PanelUser From(AppUser staff, bool mustChangePassword) =>
        new(staff.Id, staff.Name ?? "", staff.Email ?? "", staff.StaffRole ?? StaffRoles.Staff, mustChangePassword);
}

public sealed record PanelLoginRequest(
    [Required, StringLength(256)] string Email, [Required, StringLength(128)] string Password);

/// <param name="Step">One of <see cref="LoginSteps"/>.</param>
public sealed record PanelLoginResponse(string Step);

public static class LoginSteps
{
    public const string TwoFactor = "twoFactor";
    public const string TwoFactorSetup = "twoFactorSetup";
}

public sealed record TwoFactorSetup(string SharedKey, string OtpauthUri, string QrSvg);

public sealed record TwoFactorVerifyRequest([Required, StringLength(64)] string Code);

/// <param name="User">Who is signed in now.</param>
/// <param name="RecoveryCodes">Shown once, right after the set-up; otherwise null.</param>
public sealed record TwoFactorVerified(PanelUser User, IReadOnlyList<string>? RecoveryCodes);

public sealed record PanelSession(PanelUser? User, bool Demo, DateTimeOffset ServerTime);

public sealed record PanelPasswordRequest(
    [Required, StringLength(128)] string CurrentPassword, [Required, StringLength(128)] string NewPassword);

public sealed record PanelStaff(
    Guid Id, string Name, string Email, string Role, bool Active, bool TwoFactorEnabled, DateTimeOffset? LastLoginAt)
{
    public static PanelStaff From(AppUser staff) => new(
        staff.Id, staff.Name ?? "", staff.Email ?? "", staff.StaffRole ?? StaffRoles.Staff, staff.Active,
        staff.TwoFactorEnabled, staff.LastLoginAt);
}

public sealed record StaffCreateRequest(
    [Required, StringLength(AppUser.NameLength)] string Name,
    [Required, StringLength(256), EmailAddress] string Email,
    [Required] string Role);

public sealed record StaffCreated(PanelStaff Staff, string TemporaryPassword);

public sealed record StaffUpdateRequest(string? Role, bool? Active, bool? ResetTwoFactor);

public sealed record CustomerSearchRequest([StringLength(100)] string? Q, int? Page, int? PageSize);

public sealed record PanelCustomer(
    Guid Id, string Kind, string? Name, string? EmailMasked, string? PhoneMasked,
    DateTimeOffset CreatedAt, int Bookings, DateTimeOffset? LastActivityAt);

/// <summary>A customer's file; the bookings come from the domains as their own list records.</summary>
public sealed record PanelCustomerDetail(
    Guid Id, string Kind, string? Name, string? EmailMasked, string? PhoneMasked,
    DateTimeOffset CreatedAt, int Bookings, DateTimeOffset? LastActivityAt,
    IReadOnlyList<object> TicketOrders, IReadOnlyList<object> PitchBookings);

public sealed record CustomerContactRevealed(string? Email, string? Phone);

public sealed record CustomerEraseRequest([Required] string Confirm, [Required, StringLength(200)] string Reason)
{
    public const string Confirmation = "ERASE";
}

public sealed record AuditActor(Guid Id, string Name, string Role);

/// <param name="Kind">E.g. <c>match</c>.</param>
/// <param name="Id">Its id.</param>
/// <param name="Code">Its reference (<c>ML-…</c>), if it has one.</param>
/// <param name="Name">What staff call it today: a match, a place or a colleague. Never a customer, who is only an id here.</param>
public sealed record AuditSubject(string Kind, string Id, string? Code, Localized? Name = null);

public sealed record AuditItem(
    Guid Id, DateTimeOffset At, AuditActor Actor, string Action, AuditSubject Subject, string? Summary);
