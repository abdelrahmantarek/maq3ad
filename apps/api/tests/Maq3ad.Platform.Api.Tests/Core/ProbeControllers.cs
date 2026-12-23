using System.ComponentModel.DataAnnotations;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Http;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Core;

/// <summary>Minimal endpoints on each surface, to test the plumbing without any domain.</summary>
[Route("probe")]
public sealed class AppProbeController(ICurrentUser current) : AppApiController
{
    [HttpGet("me")]
    public ActionResult<Guid> Me() => current.RequiredId;

    [HttpGet("public")]
    [AllowAnonymous]
    public ActionResult<ProbeUser> Public() => new ProbeUser(current.Id, current.Kind);

    [HttpPost("input")]
    [AllowAnonymous]
    public ActionResult<ProbeInput> Input(ProbeInput input) => input;

    [HttpGet("error")]
    [AllowAnonymous]
    public ActionResult<string> Error() => Respond<string>(ProbeErrors.TooMany.With(("max", 6)));

    [HttpGet("polled")]
    [AllowAnonymous]
    public ActionResult<int> Polled() => ClientHas("rev-7") ? StatusCode(304) : 7;

    [HttpGet("crash")]
    [AllowAnonymous]
    public ActionResult<string> Crash() => throw new InvalidOperationException("secret detail");
}

[Route("probe")]
public sealed class PanelProbeController(ICurrentUser current) : PanelApiController
{
    [HttpGet("staff")]
    public ActionResult<Guid> Staff() => current.RequiredId;

    [HttpGet("admin")]
    [Authorize(Policy = Policies.Admin)]
    public ActionResult<Guid> Admin() => current.RequiredId;

    [HttpGet("pending")]
    [AllowAnonymous]
    public ActionResult<ProbePending> Pending() => new ProbePending(current.Id, current.PendingStaffId);
}

public sealed record ProbeUser(Guid? Id, string? Kind);

public sealed record ProbePending(Guid? Id, Guid? PendingStaffId);

public sealed record ProbeInput(
    [StringLength(5)] string Name, [Range(1, 4)] int Slots, Contact Contact, DateTimeOffset StartsAt, string? Note = null);

public static class ProbeErrors
{
    public static readonly ErrorDef TooMany = new("probe_too_many", 422, "الحد {max} مقاعد.", "The limit is {max} seats.");
}

public sealed class ProbeApp() : TestApp(Settings())
{
    public static void AddProbes(IServiceCollection services) =>
        services.AddMvcCore().AddApplicationPart(typeof(AppProbeController).Assembly);

    private static TestAppSettings Settings() => new() { Services = AddProbes };
}
