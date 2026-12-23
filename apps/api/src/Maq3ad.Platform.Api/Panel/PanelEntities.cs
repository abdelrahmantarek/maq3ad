namespace Maq3ad.Platform.Api.Panel;

/// <summary>
/// The authenticator secret of one staff account. The row appears with the first set-up attempt;
/// it is in force once <see cref="EnabledAt"/> is set, together with <c>AppUser.TwoFactorEnabled</c>.
/// </summary>
public sealed class StaffTwoFactor
{
    public const int SealedSecretMaxLength = 128;

    public required Guid UserId { get; init; }

    /// <summary>Encrypted by <see cref="SecretBox"/>.</summary>
    public required byte[] SealedSecret { get; set; }

    /// <summary>
    /// The sign-in that started the set-up. Another sign-in gets a new secret, so nobody inherits
    /// one that somebody else may have seen.
    /// </summary>
    public required Guid SetupSessionId { get; set; }

    public required DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset? EnabledAt { get; set; }

    /// <summary>The newest time step that was accepted; that step and older ones are replays.</summary>
    public long? LastAcceptedStep { get; set; }

    public int FailedAttempts { get; set; }

    public DateTimeOffset? PausedUntil { get; set; }
}

/// <summary>One single-use code that stands in for the authenticator.</summary>
public sealed class StaffRecoveryCode
{
    public required Guid Id { get; init; }

    public required Guid UserId { get; init; }

    public required byte[] Salt { get; init; }

    public required byte[] Hash { get; init; }

    public required DateTimeOffset CreatedAt { get; init; }

    public DateTimeOffset? UsedAt { get; set; }
}

/// <summary>
/// Exists while a staff account has a password that somebody else chose and handed over; choosing an
/// own one removes the row.
/// </summary>
public sealed class StaffTemporaryPassword
{
    public required Guid UserId { get; init; }

    /// <summary>From then on the password is refused.</summary>
    public required DateTimeOffset ExpiresAt { get; init; }
}

/// <summary>
/// Proof that housekeeping ran: what, when and how many rows. It identifies nobody.
/// </summary>
public sealed class MaintenanceRun
{
    public const int KindMaxLength = 48;

    public required Guid Id { get; init; }

    /// <summary>One of <see cref="MaintenanceKinds"/>.</summary>
    public required string Kind { get; init; }

    public required DateTimeOffset RanAt { get; init; }

    public required int Count { get; init; }

    /// <summary>For the daily run: the scheduled moment, unique so that only one server takes it.</summary>
    public DateTimeOffset? Slot { get; init; }
}

public static class MaintenanceKinds
{
    /// <summary>The daily retention run was taken by a server.</summary>
    public const string RetentionDay = "retention.day";

    public const string StaleContacts = "retention.staleContacts";
    public const string Accounts = "retention.accounts";
    public const string AuditEntries = "retention.auditEntries";
    public const string EndedSessions = "retention.endedSessions";

    public const string SessionsRevoked = "access.sessionsRevoked";
    public const string CalendarLinksRevoked = "access.calendarLinksRevoked";
}
