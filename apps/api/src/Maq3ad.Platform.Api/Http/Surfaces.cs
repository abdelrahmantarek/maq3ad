using System.Reflection;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Errors;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ApplicationModels;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.Net.Http.Headers;

namespace Maq3ad.Platform.Api.Http;

/// <summary>
/// A surface is a group of endpoints with its own base path. A surface that is not enabled in
/// <c>Api:Surfaces</c> is not mapped at all: its controllers are never registered.
/// </summary>
public static class Surfaces
{
    public const string App = "app";
    public const string Panel = "panel";
    public const string Dev = "dev";

    public const string AppPath = "api/app/v1";
    public const string PanelPath = "api/panel/v1";
    public const string DevPath = "api/dev";

    public static readonly IReadOnlyList<string> All = [App, Panel, Dev];

    public static bool IsPanel(PathString path) => path.StartsWithSegments($"/{PanelPath}");
}

[AttributeUsage(AttributeTargets.Class)]
public sealed class SurfaceAttribute(string name, string path) : Attribute
{
    public string Name { get; } = name;

    public string Path { get; } = path;
}

/// <summary>Turns results into responses. Derive from the class of a surface, not from this one.</summary>
[ApiController]
public abstract class ApiController : ControllerBase
{
    /// <summary>200 with the value, or the problem.</summary>
    protected ActionResult<T> Respond<T>(Result<T> result) => result.Failed ? Fail(result.Error) : Ok(result.Value);

    /// <summary>204, or the problem.</summary>
    protected ActionResult Respond(Result result) => result.Failed ? Fail(result.Error) : NoContent();

    /// <summary>201 with the value, or the problem.</summary>
    protected ActionResult<T> RespondCreated<T>(Result<T> result) =>
        result.Failed ? Fail(result.Error) : StatusCode(StatusCodes.Status201Created, result.Value);

    /// <summary>
    /// For answers that clients poll. Sends the revision as <c>ETag</c> and returns true when the
    /// client already has it: answer <c>StatusCode(304)</c> then, without computing the body.
    /// </summary>
    protected bool ClientHas(string revision)
    {
        var tag = new EntityTagHeaderValue($"\"{revision}\"");
        Response.Headers.ETag = tag.ToString();
        Response.Headers.CacheControl = "private, no-cache";
        return Request.GetTypedHeaders().IfNoneMatch.Any(known => known.Compare(tag, useStrongComparison: false));
    }

    /// <summary>The problem response of an error.</summary>
    protected ObjectResult Fail(Error error) => ProblemWriter.Result(HttpContext, error);
}

/// <summary>
/// Customer endpoints under <c>/api/app/v1</c>. Every action needs a customer session (guest or
/// member) unless it says <c>[AllowAnonymous]</c>. Route templates are relative to the base path.
/// </summary>
[Surface(Surfaces.App, Surfaces.AppPath)]
[Authorize(Policy = Policies.Customer)]
public abstract class AppApiController : ApiController;

/// <summary>
/// Staff endpoints under <c>/api/panel/v1</c>. Every action needs a staff session with the second
/// factor done; add <c>[Authorize(Policy = Policies.Admin)]</c> for what only admins may do.
/// </summary>
[Surface(Surfaces.Panel, Surfaces.PanelPath)]
[Authorize(Policy = Policies.Staff)]
public abstract class PanelApiController : ApiController;

/// <summary>Development helpers under <c>/api/dev</c>; never registered outside development.</summary>
[Surface(Surfaces.Dev, Surfaces.DevPath)]
[AllowAnonymous]
public abstract class DevApiController : ApiController;

/// <summary>Leaves the controllers of disabled surfaces out of the application.</summary>
internal sealed class SurfaceControllers(IReadOnlySet<string> enabled) : ControllerFeatureProvider
{
    protected override bool IsController(TypeInfo typeInfo) =>
        base.IsController(typeInfo)
        && typeInfo.GetCustomAttribute<SurfaceAttribute>(inherit: true) is { } surface
        && enabled.Contains(surface.Name);
}

/// <summary>Puts the surface's base path in front of every route of its controllers.</summary>
internal sealed class SurfaceRoutes : IControllerModelConvention
{
    public void Apply(ControllerModel controller)
    {
        var path = controller.ControllerType.GetCustomAttribute<SurfaceAttribute>(inherit: true)!.Path;
        var prefix = new AttributeRouteModel(new RouteAttribute(path));
        foreach (var selector in controller.Selectors)
        {
            selector.AttributeRouteModel =
                AttributeRouteModel.CombineAttributeRouteModel(prefix, selector.AttributeRouteModel);
        }
    }
}
