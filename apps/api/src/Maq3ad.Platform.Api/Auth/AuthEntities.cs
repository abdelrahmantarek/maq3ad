using Maq3ad.Platform.Api.Http;
using Microsoft.AspNetCore.Identity;

namespace Maq3ad.Platform.Api.Auth;

/// <summary>
/// Everyone with a session: visitors without an account (guests), members and staff. Rows are
/// never deleted: erasing an account empties it and leaves an id that bookings can still point to.
/// </summary>
public sealed class AppUser : IdentityUser<Guid>
{
    public const int NameLength = 80;

    /// <summary>One of <see cref="UserKinds"/>.</summary>
    public required string Kind { get; set; }

    /// <summary>One of <see cref="StaffRoles"/> for staff, otherwise null.</summary>
    public string? StaffRole { get; set; }

    [PersonalData]
    public string? Name { get; set; }

    public string Locale { get; set; } = Languages.Arabic;

    public bool MarketingConsent { get; set; }

    /// <summary>False for a staff account that was switched off.</summary>
    public bool Active { get; set; } = true;

    public required DateTimeOffset CreatedAt { get; init; }

    /// <summary>Last use of a session, to the nearest quarter of an hour.</summary>
    public DateTimeOffset LastSeenAt { get; set; }

    public DateTimeOffset? LastLoginAt { get; set; }

    /// <summary>Set on a guest whose bookings moved to this member at sign-in.</summary>
    public Guid? MergedIntoId { get; set; }

    /// <summary>Set once the identity was erased; the account can never be used again.</summary>
    public DateTimeOffset? ErasedAt { get; set; }

    public bool IsCustomer => Kind is UserKinds.Guest or UserKinds.Member;
}

public static class UserKinds
{
    public const string Guest = "guest";
    public const string Member = "member";
    public const string Staff = "staff";
}

public static class StaffRoles
{
    /// <summary>Everything, including customers, the audit log and staff accounts.</summary>
    public const string Admin = "admin";

    /// <summary>The calendar, bookings, orders and check-in.</summary>
    public const string Staff = "staff";

    public static bool IsKnown(string? role) => role is Admin or Staff;
}

/// <summary>
/// One signed-in browser. Only the hash of the cookie is stored. A session dies with its expiry,
/// when it is revoked, or as soon as the user's security stamp changes (password, two-factor).
/// </summary>
public sealed class UserSession
{
    public required Guid Id { get; init; }

    public required byte[] TokenHash { get; init; }

    public required Guid UserId { get; init; }

    /// <summary>One of <see cref="SessionRealms"/>.</summary>
    public required string Realm { get; init; }

    public required string SecurityStamp { get; set; }

    /// <summary>For staff: false between the password and the second factor.</summary>
    public required bool Complete { get; init; }

    public required DateTimeOffset CreatedAt { get; init; }

    public required DateTimeOffset LastSeenAt { get; set; }

    public required DateTimeOffset ExpiresAt { get; set; }

    public DateTimeOffset? RevokedAt { get; set; }
}

public static class SessionRealms
{
    public const string Customer = "customer";
    public const string Panel = "panel";
}

/// <summary>
/// A consent as it was given or withdrawn. Rows are only ever added; the database refuses to
/// change or delete them.
/// </summary>
public sealed class ConsentRecord
{
    public required Guid Id { get; init; }

    public required Guid UserId { get; init; }

    /// <summary>One of <see cref="ConsentKinds"/>.</summary>
    public required string Kind { get; init; }

    public required bool Granted { get; init; }

    /// <summary>Version of the text that was shown.</summary>
    public required string TextVersion { get; init; }

    public required string Language { get; init; }

    /// <summary>Where it was given: <c>registration</c>, <c>tickets</c>, <c>pitch</c>, <c>account</c>.</summary>
    public required string Source { get; init; }

    /// <summary>The order or booking it was given for.</summary>
    public Guid? SubjectId { get; init; }

    public required DateTimeOffset At { get; init; }
}

public static class ConsentKinds
{
    public const string Terms = "terms";
    public const string Adult = "adult";
    public const string DataTransfer = "dataTransfer";
    public const string Marketing = "marketing";
}

/// <summary>A single-use link sent by e-mail. Only the hash is stored.</summary>
public sealed class AccountToken
{
    public required Guid Id { get; init; }

    public required Guid UserId { get; init; }

    /// <summary>One of <see cref="AccountTokenPurposes"/>.</summary>
    public required string Purpose { get; init; }

    public required byte[] TokenHash { get; init; }

    public required DateTimeOffset CreatedAt { get; init; }

    public required DateTimeOffset ExpiresAt { get; init; }

    public DateTimeOffset? UsedAt { get; set; }
}

public static class AccountTokenPurposes
{
    public const string ResetPassword = "resetPassword";
    public const string VerifyEmail = "verifyEmail";
}

public static class DataRequestKinds
{
    public const string Export = "export";
    public const string Erasure = "erasure";
    public const string Rectification = "rectification";
}

/// <summary>
/// That somebody exercised a data right, without saying who: what, when, through which channel and
/// how it ended.
/// </summary>
public sealed class DataRequest
{
    public required Guid Id { get; init; }

    /// <summary>One of <see cref="DataRequestKinds"/>.</summary>
    public required string Kind { get; init; }

    /// <summary>One of <see cref="DataRequestChannels"/>.</summary>
    public required string Channel { get; init; }

    public required string Outcome { get; init; }

    public required DateTimeOffset At { get; init; }
}
