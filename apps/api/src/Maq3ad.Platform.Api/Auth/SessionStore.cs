using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Auth;

/// <summary>
/// The sessions in the database. Web code uses <see cref="ISignIn"/>, which also handles the
/// cookie; this class is for work without a request (revoking, housekeeping, tests).
/// </summary>
public sealed class SessionStore(PlatformDbContext db, TimeProvider time, IOptions<SessionOptions> options)
{
    /// <summary>How stale "last seen" may get before a request writes it again.</summary>
    private static readonly TimeSpan SeenPrecision = TimeSpan.FromMinutes(15);

    /// <summary>Creates a session and returns the secret for its cookie.</summary>
    /// <param name="user">The user, already saved.</param>
    /// <param name="realm">One of <see cref="SessionRealms"/>.</param>
    /// <param name="complete">False only for staff who still owe the second factor.</param>
    /// <param name="cancellationToken">Cancels the call.</param>
    public async Task<(string Token, UserSession Session)> CreateAsync(
        AppUser user, string realm, bool complete, CancellationToken cancellationToken)
    {
        if ((realm == SessionRealms.Panel) != (user.Kind == UserKinds.Staff))
        {
            throw new InvalidOperationException($"A {user.Kind} cannot have a {realm} session.");
        }

        var now = time.Now();
        var token = Tokens.New();
        var session = new UserSession
        {
            Id = Guid.CreateVersion7(now),
            TokenHash = Tokens.Hash(token),
            UserId = user.Id,
            Realm = realm,
            SecurityStamp = user.SecurityStamp ?? throw new InvalidOperationException("The user has no security stamp."),
            Complete = complete,
            CreatedAt = now,
            LastSeenAt = now,
            ExpiresAt = now + Lifetime(realm, complete),
        };
        db.UserSessions.Add(session);
        await db.SaveChangesAsync(cancellationToken);
        return (token, session);
    }

    /// <summary>The live session of a cookie together with its user, read fresh on every request.</summary>
    internal async Task<(UserSession Session, AppUser User)?> FindAsync(string token, string realm, CancellationToken cancellationToken)
    {
        var hash = Tokens.Hash(token);
        var now = time.Now();
        var oldest = now - MemberMaximum;
        var found = await (
            from session in db.UserSessions.AsNoTracking()
            join user in db.Users.AsNoTracking() on session.UserId equals user.Id
            where session.TokenHash == hash
                && session.Realm == realm
                && session.RevokedAt == null
                && session.ExpiresAt > now
                && (user.Kind != UserKinds.Member || session.CreatedAt > oldest)
                && session.SecurityStamp == user.SecurityStamp
                && user.ErasedAt == null
                && user.Active
            select new { session, user }).SingleOrDefaultAsync(cancellationToken);
        return found is null ? null : (found.session, found.user);
    }

    /// <summary>
    /// Notes that the session was used. Customer sessions slide, those of members up to
    /// <see cref="SessionOptions.MemberMaxDays"/>: the answer is the lifetime with which the cookie
    /// should be sent again, or null when it stays as it is.
    /// </summary>
    internal async Task<TimeSpan?> TouchAsync(UserSession session, AppUser user, CancellationToken cancellationToken)
    {
        var now = time.Now();
        if (!session.Complete || now - session.LastSeenAt < SeenPrecision)
        {
            return null;
        }

        var slides = session.Realm == SessionRealms.Customer;
        var expiresAt = slides ? now + Lifetime(session.Realm, complete: true) : session.ExpiresAt;
        if (user.Kind == UserKinds.Member && session.CreatedAt + MemberMaximum < expiresAt)
        {
            expiresAt = session.CreatedAt + MemberMaximum;
        }

        await db.UserSessions.Where(row => row.Id == session.Id).ExecuteUpdateAsync(
            set => set.SetProperty(row => row.LastSeenAt, now).SetProperty(row => row.ExpiresAt, expiresAt), cancellationToken);
        await db.Users.Where(row => row.Id == session.UserId).ExecuteUpdateAsync(
            set => set.SetProperty(row => row.LastSeenAt, now), cancellationToken);
        session.LastSeenAt = now;
        session.ExpiresAt = expiresAt;
        return slides ? expiresAt - now : null;
    }

    public Task<int> RevokeAsync(Guid sessionId, CancellationToken cancellationToken) =>
        RevokeAsync(db.UserSessions.Where(row => row.Id == sessionId), cancellationToken);

    /// <summary>Signs a user out everywhere, optionally except for one session.</summary>
    public Task<int> RevokeUserAsync(Guid userId, Guid? exceptSessionId, CancellationToken cancellationToken) =>
        RevokeAsync(db.UserSessions.Where(row => row.UserId == userId && row.Id != exceptSessionId), cancellationToken);

    /// <summary>Signs everyone out at once (incident response, AC-10).</summary>
    public Task<int> RevokeEveryoneAsync(CancellationToken cancellationToken) =>
        RevokeAsync(db.UserSessions, cancellationToken);

    /// <summary>
    /// Lets one session survive a change of the security stamp, with a new secret: a copy of the old cookie is worth
    /// nothing. Returns the secret and how long it lasts. Web code uses <see cref="ISignIn.RenewAsync"/>.
    /// </summary>
    internal async Task<(string Token, TimeSpan Lifetime)> RenewAsync(Guid sessionId, string securityStamp, CancellationToken cancellationToken)
    {
        var token = Tokens.New();
        var hash = Tokens.Hash(token);
        await db.UserSessions.Where(row => row.Id == sessionId).ExecuteUpdateAsync(
            set => set.SetProperty(row => row.TokenHash, hash).SetProperty(row => row.SecurityStamp, securityStamp), cancellationToken);
        var expiresAt = await db.UserSessions.Where(row => row.Id == sessionId).Select(row => row.ExpiresAt).SingleAsync(cancellationToken);
        return (token, expiresAt - time.Now());
    }

    /// <summary>
    /// Lets one session survive a change of the security stamp and keep its cookie: the browser in which the user just
    /// changed the password stays signed in, all others are signed out.
    /// </summary>
    public Task<int> AdoptStampAsync(Guid sessionId, string securityStamp, CancellationToken cancellationToken) =>
        db.UserSessions.Where(row => row.Id == sessionId).ExecuteUpdateAsync(
            set => set.SetProperty(row => row.SecurityStamp, securityStamp), cancellationToken);

    /// <summary>Deletes sessions that ended more than a day ago.</summary>
    public Task<int> DeleteEndedAsync(CancellationToken cancellationToken)
    {
        var before = time.Now().AddDays(-1);
        return db.UserSessions.Where(row => row.ExpiresAt < before || row.RevokedAt < before)
            .ExecuteDeleteAsync(cancellationToken);
    }

    internal TimeSpan Lifetime(string realm, bool complete) =>
        !complete ? TimeSpan.FromMinutes(options.Value.PendingMinutes)
        : realm == SessionRealms.Panel ? TimeSpan.FromHours(options.Value.PanelHours)
        : TimeSpan.FromDays(options.Value.CustomerDays);

    private TimeSpan MemberMaximum => TimeSpan.FromDays(options.Value.MemberMaxDays);

    private Task<int> RevokeAsync(IQueryable<UserSession> sessions, CancellationToken cancellationToken)
    {
        var now = time.Now();
        return sessions.Where(row => row.RevokedAt == null).ExecuteUpdateAsync(
            set => set.SetProperty(row => row.RevokedAt, now), cancellationToken);
    }
}
