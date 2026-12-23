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
    PlatformDbContext db, UserManager<AppUser> users, IPasswordHasher<AppUser> hasher, TimeProvider time)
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
        var normalized = users.NormalizeEmail(email?.Trim());
        var user = await db.Users.AsNoTracking().SingleOrDefaultAsync(row =>
            row.NormalizedEmail == normalized && row.Kind == kind && row.Active && row.ErasedAt == null, cancellationToken);
        return await VerifyAsync(user, password, cancellationToken) ? user! : AuthErrors.InvalidCredentials;
    }

    /// <summary>Whether the signed-in user knows the password; counts failures like a sign-in.</summary>
    public async Task<bool> ConfirmAsync(Guid userId, string? password, CancellationToken cancellationToken) =>
        await VerifyAsync(
            await db.Users.AsNoTracking().SingleOrDefaultAsync(row => row.Id == userId, cancellationToken), password, cancellationToken);

    /// <summary>
    /// Stores a new password and signs the user out everywhere, by changing the security stamp.
    /// Returns the new stamp for <see cref="SessionStore.AdoptStampAsync"/>.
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

    private async Task<bool> VerifyAsync(AppUser? user, string? password, CancellationToken cancellationToken)
    {
        var now = time.Now();
        // Hash in every case, also for unknown addresses and paused accounts.
        var candidate = password is { Length: <= MaxLength } ? password : "";
        var matches = hasher.VerifyHashedPassword(user ?? Nobody, user?.PasswordHash ?? NobodysHash.Value, candidate)
            != PasswordVerificationResult.Failed;
        if (user?.PasswordHash is null || user.LockoutEnd > now)
        {
            return false;
        }

        if (matches)
        {
            if (user.AccessFailedCount > 0 || user.LockoutEnd is not null)
            {
                await db.Users.Where(row => row.Id == user.Id).ExecuteUpdateAsync(set => set
                    .SetProperty(row => row.AccessFailedCount, 0)
                    .SetProperty(row => row.LockoutEnd, (DateTimeOffset?)null), cancellationToken);
            }

            return true;
        }

        // One statement, so that parallel guesses are all counted.
        var pausedUntil = now + Pause;
        await db.Users.Where(row => row.Id == user.Id).ExecuteUpdateAsync(set => set
            .SetProperty(row => row.LockoutEnd, row => row.AccessFailedCount + 1 >= MaxFailures ? pausedUntil : row.LockoutEnd)
            .SetProperty(row => row.AccessFailedCount, row => row.AccessFailedCount + 1 >= MaxFailures ? 0 : row.AccessFailedCount + 1),
            cancellationToken);
        return false;
    }
}
