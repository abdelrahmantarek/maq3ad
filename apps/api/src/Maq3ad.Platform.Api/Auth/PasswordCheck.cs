using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Auth;

/// <summary>
/// Checks passwords for customers and staff alike. Five wrong ones in a row pause the account for a
/// quarter of an hour. Every refusal is the same <c>invalid_credentials</c> and takes about the same
/// time, so an answer never tells whether an address has an account.
/// </summary>
public sealed class PasswordCheck(
    PlatformDbContext db, UserManager<AppUser> users, IPasswordHasher<AppUser> hasher, TimeProvider time,
    ILogger<PasswordCheck> logger)
{
    public const int MaxFailures = 5;
    public const int MinLength = 8;
    public const int MaxLength = 128;

    public static readonly TimeSpan Pause = TimeSpan.FromMinutes(15);

    private static readonly AppUser Nobody = new() { Kind = UserKinds.Guest, CreatedAt = DateTimeOffset.UnixEpoch };
    private static readonly Lazy<string> NobodysHash = new(() => new PasswordHasher<AppUser>().HashPassword(Nobody, Tokens.New()));

    /// <summary>At least 8 characters with a letter and a digit.</summary>
    public static bool IsAcceptable(string? password) =>
        password is { Length: >= MinLength and <= MaxLength } && password.Any(char.IsLetter) && password.Any(char.IsDigit);

    public string Hash(string password) => hasher.HashPassword(Nobody, password);

    /// <summary>The open account of this kind (<see cref="UserKinds"/>) with this e-mail and password.</summary>
    public async Task<Result<AppUser>> SignInAsync(string? email, string? password, string kind, CancellationToken cancellationToken)
    {
        var address = email?.Trim();
        var normalized = string.IsNullOrEmpty(address) || !PlainText.IsLine(address) ? null : users.NormalizeEmail(address);
        var user = normalized is null ? null : await db.Users.AsNoTracking().SingleOrDefaultAsync(row =>
            row.NormalizedEmail == normalized && row.Kind == kind && row.Active && row.ErasedAt == null, cancellationToken);
        return await VerifyAsync(user, password, "sign-in", kind, cancellationToken) ? user! : AuthErrors.InvalidCredentials;
    }

    /// <summary>Whether the signed-in user knows the password; counts failures like a sign-in.</summary>
    public async Task<bool> ConfirmAsync(Guid userId, string? password, CancellationToken cancellationToken)
    {
        var user = await db.Users.AsNoTracking().SingleOrDefaultAsync(row => row.Id == userId, cancellationToken);
        return await VerifyAsync(user, password, "confirmation", user?.Kind ?? "unknown", cancellationToken);
    }

    /// <summary>
    /// Stores a new password and signs the user out everywhere, by changing the security stamp.
    /// Returns the new stamp; <see cref="ISignIn.RenewAsync"/> keeps the browser that made the change signed in.
    /// </summary>
    public async Task<string> SetAsync(Guid userId, string password, CancellationToken cancellationToken)
    {
        var stamp = Tokens.New();
        var hash = Hash(password);
        await db.Users.Where(row => row.Id == userId).ExecuteUpdateAsync(set => set
            .SetProperty(row => row.PasswordHash, hash)
            .SetProperty(row => row.SecurityStamp, stamp)
            .SetProperty(row => row.ConcurrencyStamp, stamp)
            .SetProperty(row => row.AccessFailedCount, 0)
            .SetProperty(row => row.LockoutEnd, (DateTimeOffset?)null), cancellationToken);
        return stamp;
    }

    private async Task<bool> VerifyAsync(
        AppUser? user, string? password, string purpose, string kind, CancellationToken cancellationToken)
    {
        if (db.Database.CurrentTransaction is not null)
        {
            throw new InvalidOperationException("Check passwords before the transaction: a rollback would forget the failed attempt.");
        }

        var failures = await CountAttemptAsync(user?.Id ?? Guid.Empty, cancellationToken);
        var counted = failures is not null;
        // Hash in every case, also for unknown addresses and paused accounts.
        var candidate = password is { Length: <= MaxLength } ? password : "";
        var (owner, hash) = counted ? (user!, user!.PasswordHash!) : (Nobody, NobodysHash.Value);
        var matches = hasher.VerifyHashedPassword(owner, hash, candidate) != PasswordVerificationResult.Failed;
        if (!counted || !matches)
        {
            // By id and never by address: people mistype it, and sometimes type their password there.
            logger.LogWarning(
                SecurityEvents.PasswordRefused, "PasswordRefused at {Purpose}: {Reason}, {Kind} {UserId}",
                purpose, user?.PasswordHash is null ? "no such account" : counted ? "wrong password" : "account paused", kind, user?.Id);
            if (failures == MaxFailures)
            {
                logger.LogWarning(
                    SecurityEvents.AccountPaused, "AccountPaused for {Minutes} minutes after {Failures} wrong passwords: {Kind} {UserId}",
                    (int)Pause.TotalMinutes, MaxFailures, kind, user!.Id);
            }

            return false;
        }

        await db.Users.Where(row => row.Id == user!.Id).ExecuteUpdateAsync(set => set
            .SetProperty(row => row.AccessFailedCount, 0)
            .SetProperty(row => row.LockoutEnd, (DateTimeOffset?)null), cancellationToken);
        return true;
    }

    /// <summary>
    /// Takes one of the five attempts before the password is looked at, and takes it as failed until it turns out
    /// right. One conditional statement, so that guesses sent all at once cannot get in before the count.
    /// Returns which attempt in a row this is, the fifth pauses the account; null when it is already paused or has no
    /// password.
    /// </summary>
    private async Task<int?> CountAttemptAsync(Guid userId, CancellationToken cancellationToken)
    {
        var now = time.Now();
        var counted = await db.Database.SqlQuery<int>(
            $"""
            UPDATE platform."Users" SET
              "LockoutEnd" = CASE WHEN "AccessFailedCount" + 1 >= {MaxFailures} THEN {now + Pause} END,
              "AccessFailedCount" = CASE WHEN "AccessFailedCount" + 1 >= {MaxFailures} THEN 0 ELSE "AccessFailedCount" + 1 END
            WHERE "Id" = {userId} AND "PasswordHash" IS NOT NULL AND ("LockoutEnd" IS NULL OR "LockoutEnd" <= {now})
            RETURNING CASE WHEN "AccessFailedCount" = 0 THEN {MaxFailures} ELSE "AccessFailedCount" END AS "Value"
            """).ToListAsync(cancellationToken);
        return counted.Count == 0 ? null : counted[0];
    }
}
