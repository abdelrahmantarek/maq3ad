using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Panel;

/// <param name="Code">The next code the sign-in will accept.</param>
/// <param name="UsableAt">Now, or a moment ahead when the codes of this half minute are used up.</param>
/// <param name="ServerTime">The server's clock.</param>
public sealed record DevTotpCode(string Code, DateTimeOffset UsableAt, DateTimeOffset ServerTime);

/// <summary>
/// Stands in for an authenticator app in automated tests and local trials. Like everything on the
/// development surface it does not exist elsewhere.
/// </summary>
[Route("totp")]
public sealed class DevTotpController(
    PlatformDbContext db, SecretBox box, ILookupNormalizer normalizer, TimeProvider time) : DevApiController
{
    [HttpGet]
    public async Task<ActionResult<DevTotpCode>> Get([FromQuery] string email, CancellationToken cancellationToken)
    {
        var normalized = normalizer.NormalizeEmail(email.Trim());
        var factor = await (
            from row in db.StaffTwoFactors.AsNoTracking()
            join user in db.Users on row.UserId equals user.Id
            where user.NormalizedEmail == normalized && user.Kind == UserKinds.Staff
            select row).SingleOrDefaultAsync(cancellationToken);
        if (factor is null || box.Open(factor.SealedSecret, factor.UserId) is not { } secret)
        {
            return Fail(CommonErrors.NotFound);
        }

        // An accepted code never works twice, so after a sign-in the next one is what helps.
        var now = time.Now();
        var current = Totp.StepAt(now);
        var step = Math.Max(current, (factor.LastAcceptedStep ?? 0) + 1);
        var usableAt = step <= current + Totp.DriftSteps ? now : Totp.StartOf(step - Totp.DriftSteps);
        return new DevTotpCode(Totp.CodeForStep(secret, step), usableAt, now);
    }
}
