using System.Globalization;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Http;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Maq3ad.Platform.Api.Panel;

/// <summary>
/// The panel's front door. Everything here answers without a complete session, so each action
/// checks by itself which step the browser is in.
/// </summary>
[Route("auth")]
public sealed class PanelAuthController(StaffSignInService signIn) : PanelApiController
{
    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimits.Sensitive)]
    public async Task<ActionResult<PanelLoginResponse>> Login(PanelLoginRequest request, CancellationToken cancellationToken) =>
        Respond(await signIn.LoginAsync(request, cancellationToken));

    [HttpPost("2fa/setup")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimits.Sensitive)]
    public async Task<ActionResult<TwoFactorSetup>> Setup(CancellationToken cancellationToken) =>
        Respond(await signIn.SetupAsync(cancellationToken));

    [HttpPost("2fa/verify")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimits.Sensitive)]
    public async Task<ActionResult<TwoFactorVerified>> Verify(TwoFactorVerifyRequest request, CancellationToken cancellationToken)
    {
        var result = await signIn.VerifyAsync(request.Code, cancellationToken);
        if (result.Error is { Def: var def, Params: { } details } && def == CommonErrors.RateLimited)
        {
            Response.Headers.RetryAfter = Convert.ToString(details["retryAfterSeconds"], CultureInfo.InvariantCulture);
        }

        return Respond(result);
    }

    [HttpGet("session")]
    [AllowAnonymous]
    public Task<PanelSession> Session(CancellationToken cancellationToken) => signIn.SessionAsync(cancellationToken);

    [HttpPost("logout")]
    [AllowAnonymous]
    public async Task<NoContentResult> Logout(CancellationToken cancellationToken)
    {
        await signIn.LogoutAsync(cancellationToken);
        return NoContent();
    }

    [HttpPost("password")]
    [EnableRateLimiting(RateLimits.Sensitive)]
    public async Task<ActionResult> ChangePassword(PanelPasswordRequest request, CancellationToken cancellationToken) =>
        Respond(await signIn.ChangePasswordAsync(request, cancellationToken));
}
