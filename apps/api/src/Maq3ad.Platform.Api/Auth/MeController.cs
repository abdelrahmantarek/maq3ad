using Maq3ad.Platform.Api.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Maq3ad.Platform.Api.Auth;

[Route("me")]
public sealed class MeController(ProfileService profile) : AppApiController
{
    [HttpPatch]
    public async Task<ActionResult<UserResponse>> Update(UpdateProfileRequest request, CancellationToken cancellationToken) =>
        Respond((await profile.UpdateAsync(request, cancellationToken)).Map(user => new UserResponse(user)));

    [HttpPost("password")]
    [EnableRateLimiting(RateLimits.Sensitive)]
    public async Task<ActionResult> ChangePassword(ChangePasswordRequest request, CancellationToken cancellationToken) =>
        Respond(await profile.ChangePasswordAsync(request, cancellationToken));

    [HttpGet("export")]
    public async Task<ActionResult<IReadOnlyDictionary<string, object?>>> Export(CancellationToken cancellationToken)
    {
        var export = await profile.ExportAsync(cancellationToken);
        if (!export.Failed)
        {
            Response.Headers.ContentDisposition = $"attachment; filename=\"{profile.ExportFileName()}\"";
        }

        return Respond(export);
    }

    [HttpGet("deletion-preview")]
    public async Task<ActionResult<ErasurePreview>> PreviewDeletion(CancellationToken cancellationToken) =>
        await profile.PreviewDeletionAsync(cancellationToken);

    [HttpDelete]
    [EnableRateLimiting(RateLimits.Sensitive)]
    public async Task<ActionResult> Delete(DeleteAccountRequest request, CancellationToken cancellationToken) =>
        Respond(await profile.DeleteAsync(request, cancellationToken));
}
