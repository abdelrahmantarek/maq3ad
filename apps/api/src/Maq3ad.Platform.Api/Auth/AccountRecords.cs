using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Mail;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Auth;

/// <summary>The account itself: profile, sessions, consents and one-time links.</summary>
internal sealed class AccountRecords(PlatformDbContext db, SessionStore sessions, IServiceProvider services) : IAccountDataSource
{
    public string Section => "account";

    public IReadOnlyCollection<Type> Covers { get; } = [typeof(AppUser), typeof(IdentityUserToken<Guid>)];

    public async Task<object?> ExportAsync(Guid userId, CancellationToken cancellationToken)
    {
        var user = await db.Users.AsNoTracking().SingleAsync(row => row.Id == userId, cancellationToken);
        // Consents given as a guest stay with the guest's row, so follow the merge.
        var consents = await db.ConsentRecords.AsNoTracking()
            .Where(consent => consent.UserId == userId
                || db.Users.Any(guest => guest.Id == consent.UserId && guest.MergedIntoId == userId))
            .OrderBy(consent => consent.At).ThenBy(consent => consent.Id)
            .Select(consent => new
            {
                consent.Kind, consent.Granted, consent.TextVersion, consent.Language, consent.Source, consent.SubjectId, consent.At,
            })
            .ToListAsync(cancellationToken);
        var signIns = await db.UserSessions.AsNoTracking()
            .Where(session => session.UserId == userId)
            .OrderBy(session => session.CreatedAt)
            .Select(session => new { session.CreatedAt, session.LastSeenAt, session.ExpiresAt, session.RevokedAt })
            .ToListAsync(cancellationToken);
        return new
        {
            Profile = UserInfo.From(user),
            user.LastSeenAt,
            user.LastLoginAt,
            Consents = consents,
            Sessions = signIns,
        };
    }

    public Task<IReadOnlyList<ErasurePreviewItem>> PreviewErasureAsync(Guid userId, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<ErasurePreviewItem>>([]);

    public async Task EraseAsync(Erasure erasure, CancellationToken cancellationToken)
    {
        var id = erasure.UserId;
        var email = await db.Users.Where(user => user.Id == id).Select(user => user.Email).SingleAsync(cancellationToken);
        if (email is not null)
        {
            services.GetService<DevMailbox>()?.Forget(email);
        }

        await db.AccountTokens.Where(token => token.UserId == id).ExecuteDeleteAsync(cancellationToken);
        await db.UserTokens.Where(token => token.UserId == id).ExecuteDeleteAsync(cancellationToken);
        await db.UserLogins.Where(login => login.UserId == id).ExecuteDeleteAsync(cancellationToken);
        await db.UserClaims.Where(claim => claim.UserId == id).ExecuteDeleteAsync(cancellationToken);
        await sessions.RevokeUserAsync(id, null, cancellationToken);
        await EmptyAsync(id, set => set.SetProperty(user => user.ErasedAt, erasure.At), cancellationToken);
    }

    public async Task MergeAsync(Guid guestId, Guid memberId, CancellationToken cancellationToken)
    {
        await db.Database.ExecuteSqlAsync(
            $"""
            UPDATE platform."ClaimedRequests" AS moved SET "ActorId" = {memberId}
            WHERE "ActorId" = {guestId} AND NOT EXISTS (
              SELECT 1 FROM platform."ClaimedRequests" AS kept
              WHERE kept."ActorId" = {memberId} AND kept."Scope" = moved."Scope" AND kept."RequestId" = moved."RequestId")
            """, cancellationToken);
        await sessions.RevokeUserAsync(guestId, null, cancellationToken);
        await EmptyAsync(guestId, set => set.SetProperty(user => user.MergedIntoId, memberId), cancellationToken);
    }

    public Task<int> EraseStaleAsync(StaleCutoffs cutoffs, CancellationToken cancellationToken) => Task.FromResult(0);

    /// <summary>Leaves a row that says nothing about a person and that nobody can sign in to.</summary>
    private async Task EmptyAsync(
        Guid id,
        Action<Microsoft.EntityFrameworkCore.Query.UpdateSettersBuilder<AppUser>> mark,
        CancellationToken cancellationToken)
    {
        var stamp = Tokens.New();
        await db.Users.Where(user => user.Id == id).ExecuteUpdateAsync(set =>
        {
            set.SetProperty(user => user.Name, (string?)null)
                .SetProperty(user => user.Email, (string?)null)
                .SetProperty(user => user.NormalizedEmail, (string?)null)
                .SetProperty(user => user.EmailConfirmed, false)
                .SetProperty(user => user.UserName, id.ToString())
                .SetProperty(user => user.NormalizedUserName, id.ToString().ToUpperInvariant())
                .SetProperty(user => user.PhoneNumber, (string?)null)
                .SetProperty(user => user.PasswordHash, (string?)null)
                .SetProperty(user => user.MarketingConsent, false)
                .SetProperty(user => user.SecurityStamp, stamp)
                .SetProperty(user => user.ConcurrencyStamp, stamp);
            mark(set);
        }, cancellationToken);
    }
}

/// <summary>Payments hold amounts and ids only; they follow the customer and stay after an erasure.</summary>
internal sealed class PaymentRecords(PlatformDbContext db) : IAccountDataSource
{
    public string Section => "payments";

    public IReadOnlyCollection<Type> Covers { get; } = [typeof(Payments.Payment)];

    public async Task<object?> ExportAsync(Guid userId, CancellationToken cancellationToken) =>
        await db.Payments.AsNoTracking()
            .Where(payment => payment.CustomerId == userId)
            .OrderBy(payment => payment.CreatedAt)
            .Select(payment => new
            {
                payment.Id, payment.Provider, payment.SubjectKind, payment.SubjectId, payment.Status, payment.AmountMinor,
                payment.Currency, payment.Attempts, payment.CreatedAt, payment.SucceededAt, payment.RefundedAt, payment.CancelledAt,
            })
            .ToListAsync(cancellationToken);

    public Task<IReadOnlyList<ErasurePreviewItem>> PreviewErasureAsync(Guid userId, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<ErasurePreviewItem>>([]);

    public Task EraseAsync(Erasure erasure, CancellationToken cancellationToken) => Task.CompletedTask;

    public Task MergeAsync(Guid guestId, Guid memberId, CancellationToken cancellationToken) =>
        db.Payments.Where(payment => payment.CustomerId == guestId).ExecuteUpdateAsync(
            set => set.SetProperty(payment => payment.CustomerId, memberId), cancellationToken);

    public Task<int> EraseStaleAsync(StaleCutoffs cutoffs, CancellationToken cancellationToken) => Task.FromResult(0);
}
