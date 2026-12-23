using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Http;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Maq3ad.Platform.Api.Auth;

[Route("auth")]
public sealed class AuthController(AccountsService accounts, ISignIn signIn) : AppApiController
{
    [HttpGet("session")]
    [AllowAnonymous]
    public async Task<ActionResult<SessionInfo>> Session(CancellationToken cancellationToken) =>
        await accounts.SessionAsync(cancellationToken);

    [HttpPost("guest")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimits.Guests)]
    public async Task<ActionResult<UserResponse>> Guest(CancellationToken cancellationToken) =>
        new UserResponse(await accounts.GuestAsync(HttpContext.Language(), cancellationToken));

    [HttpPost("register")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimits.Sensitive)]
    public async Task<ActionResult<UserResponse>> Register(RegisterRequest request, CancellationToken cancellationToken) =>
        Respond((await accounts.RegisterAsync(request, cancellationToken)).Map(user => new UserResponse(user)));

    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimits.Sensitive)]
    public async Task<ActionResult<UserResponse>> Login(LoginRequest request, CancellationToken cancellationToken) =>
        Respond((await accounts.LoginAsync(request, cancellationToken)).Map(user => new UserResponse(user)));

    [HttpPost("logout")]
    [AllowAnonymous]
    public async Task<ActionResult> Logout(CancellationToken cancellationToken)
    {
        await signIn.EndAsync(cancellationToken);
        return Respond(Result.Ok);
    }

    [HttpPost("password/forgot")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimits.Sensitive)]
    public async Task<ActionResult> ForgotPassword(ForgotPasswordRequest request, CancellationToken cancellationToken)
    {
        await accounts.ForgotPasswordAsync(request.Email, cancellationToken);
        return StatusCode(StatusCodes.Status202Accepted);
    }

    [HttpPost("password/reset")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimits.Sensitive)]
    public async Task<ActionResult> ResetPassword(ResetPasswordRequest request, CancellationToken cancellationToken) =>
        Respond(await accounts.ResetPasswordAsync(request, cancellationToken));

    [HttpPost("email/verify")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimits.Sensitive)]
    public async Task<ActionResult> VerifyEmail(VerifyEmailRequest request, CancellationToken cancellationToken) =>
        Respond(await accounts.VerifyEmailAsync(request, cancellationToken));

    [HttpPost("email/resend")]
    [EnableRateLimiting(RateLimits.Sensitive)]
    public async Task<ActionResult> ResendVerification(CancellationToken cancellationToken)
    {
        await accounts.ResendVerificationAsync(cancellationToken);
        return StatusCode(StatusCodes.Status202Accepted);
    }
}
