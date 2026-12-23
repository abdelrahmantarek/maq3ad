using Maq3ad.Platform.Api.Http;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Maq3ad.Platform.Api.Auth;

[Route("auth")]
[AllowAnonymous]
public sealed class AuthController(AccountsService accounts) : AppApiController
{
    [HttpGet("session")]
    public async Task<ActionResult<SessionInfo>> Session(CancellationToken cancellationToken) =>
        await accounts.SessionAsync(cancellationToken);

    [HttpPost("guest")]
    [EnableRateLimiting(RateLimits.Guests)]
    public async Task<ActionResult<UserResponse>> Guest(CancellationToken cancellationToken) =>
        new UserResponse(await accounts.GuestAsync(HttpContext.Language(), cancellationToken));
}
