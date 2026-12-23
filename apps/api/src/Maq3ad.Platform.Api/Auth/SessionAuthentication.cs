using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Auth;

/// <summary>
/// Authenticates a request from the cookie of its surface. The session and the user are read from
/// the database every time, so signing out, a new password or a disabled account take effect with
/// the next request.
/// </summary>
internal sealed class SessionAuthentication(
    IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory logger,
    UrlEncoder encoder,
    SessionStore sessions,
    IHostEnvironment environment) : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public const string SchemeName = "Session";

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        if (SessionCookies.Read(Request) is not { } token)
        {
            return AuthenticateResult.NoResult();
        }

        var realm = SessionCookies.Realm(Request.Path);
        if (await sessions.FindAsync(token, realm, Context.RequestAborted) is not var (session, user))
        {
            return AuthenticateResult.NoResult();
        }

        if (await sessions.TouchAsync(session, Context.RequestAborted))
        {
            Response.Cookies.Append(SessionCookies.Name(realm), token, SessionCookies.Options(
                realm, !environment.IsDevelopment(), sessions.Lifetime(realm, complete: true)));
        }

        return AuthenticateResult.Success(new AuthenticationTicket(SessionClaims.Principal(user, session), SchemeName));
    }
}
