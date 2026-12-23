using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Http;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Auth;

/// <summary>Starts and ends the session of the browser that sent the current request.</summary>
public interface ISignIn
{
    /// <summary>
    /// Replaces the browser's session with a new one for this user and sends its cookie. The realm
    /// follows from the user: staff get a panel session, everyone else a customer session.
    /// </summary>
    /// <param name="user">The user, already saved.</param>
    /// <param name="complete">
    /// False after a staff password was accepted: a short-lived session that opens nothing but shows
    /// up as <see cref="ICurrentUser.PendingStaffId"/>. Call again with true after the second factor.
    /// </param>
    /// <param name="cancellationToken">Cancels the call.</param>
    Task<UserSession> StartAsync(AppUser user, bool complete, CancellationToken cancellationToken);

    /// <summary>
    /// Keeps this browser signed in after a change of the security stamp, with a new cookie; the old one stops
    /// working. Inside a transaction the cookie is sent once it commits.
    /// </summary>
    Task RenewAsync(string securityStamp, CancellationToken cancellationToken);

    /// <summary>Revokes the current session on the server and removes the cookie.</summary>
    Task EndAsync(CancellationToken cancellationToken);
}

internal static class SessionCookies
{
    public const string Customer = "mq_session";
    public const string Panel = "mq_panel";

    public static string Name(string realm) => realm == SessionRealms.Panel ? Panel : Customer;

    /// <summary>The session cookie that belongs to the surface of this request.</summary>
    public static string? Read(HttpRequest request) =>
        request.Cookies.TryGetValue(Name(Realm(request.Path)), out var token) && Tokens.LooksValid(token) ? token : null;

    public static string Realm(PathString path) => Surfaces.IsPanel(path) ? SessionRealms.Panel : SessionRealms.Customer;

    public static CookieOptions Options(string realm, bool secure, TimeSpan? lifetime) => new()
    {
        HttpOnly = true,
        Secure = secure,
        SameSite = SameSiteMode.Lax,
        // The panel's cookie never travels with a customer request.
        Path = realm == SessionRealms.Panel ? $"/{Surfaces.PanelPath}" : "/",
        MaxAge = lifetime,
        IsEssential = true,
    };
}

internal sealed class SignIn(
    IHttpContextAccessor accessor, PlatformDbContext db, SessionStore sessions, ICurrentUser current, IHostEnvironment environment)
    : ISignIn
{
    private HttpContext Context => accessor.HttpContext ?? throw new InvalidOperationException("There is no current request.");

    public async Task<UserSession> StartAsync(AppUser user, bool complete, CancellationToken cancellationToken)
    {
        if (current.SessionId is { } previous)
        {
            await sessions.RevokeAsync(previous, cancellationToken);
        }

        var realm = user.Kind == UserKinds.Staff ? SessionRealms.Panel : SessionRealms.Customer;
        var (token, session) = await sessions.CreateAsync(user, realm, complete, cancellationToken);
        Send(realm, token, sessions.Lifetime(realm, complete));
        if (complete && user.Kind != UserKinds.Guest)
        {
            await db.Users.Where(row => row.Id == user.Id).ExecuteUpdateAsync(
                set => set.SetProperty(row => row.LastLoginAt, session.CreatedAt), cancellationToken);
        }

        // The rest of this request already runs as the new user.
        Context.User = SessionClaims.Principal(user, session);
        return session;
    }

    public async Task RenewAsync(string securityStamp, CancellationToken cancellationToken)
    {
        var session = current.SessionId ?? throw new InvalidOperationException("There is no session to renew.");
        var (token, lifetime) = await sessions.RenewAsync(session, securityStamp, cancellationToken);
        db.AfterCommit(() => Send(SessionCookies.Realm(Context.Request.Path), token, lifetime));
    }

    public async Task EndAsync(CancellationToken cancellationToken)
    {
        var realm = SessionCookies.Realm(Context.Request.Path);
        if (current.SessionId is { } session)
        {
            await sessions.RevokeAsync(session, cancellationToken);
        }

        Context.Response.Cookies.Delete(
            SessionCookies.Name(realm), SessionCookies.Options(realm, !environment.IsDevelopment(), lifetime: null));
        Context.User = new System.Security.Claims.ClaimsPrincipal(new System.Security.Claims.ClaimsIdentity());
    }

    private void Send(string realm, string token, TimeSpan lifetime) => Context.Response.Cookies.Append(
        SessionCookies.Name(realm), token, SessionCookies.Options(realm, !environment.IsDevelopment(), lifetime));
}
