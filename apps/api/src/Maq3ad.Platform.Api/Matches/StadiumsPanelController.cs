using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Http;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Maq3ad.Platform.Api.Matches;

/// <summary>Every member of staff sees the stadiums and their layouts; making and changing them is for admins.</summary>
[Route("stadiums")]
public sealed class PanelStadiumsController(StadiumsPanelService stadiums) : PanelApiController
{
    [HttpGet]
    public Task<IReadOnlyList<PanelStadium>> List(CancellationToken cancellationToken) => stadiums.ListAsync(cancellationToken);

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<PanelStadiumDetail>> Find(Guid id, CancellationToken cancellationToken) =>
        await stadiums.FindAsync(id, cancellationToken) is { } found ? found : Fail(CommonErrors.NotFound);

    /// <summary>A layout document as it is stored, for the preview of an earlier version.</summary>
    [HttpGet("{id:guid}/layouts/{layoutVersion}")]
    public async Task<ActionResult> Layout(Guid id, string layoutVersion, CancellationToken cancellationToken) =>
        await stadiums.LayoutAsync(id, layoutVersion, cancellationToken) is { } layout
            ? File(layout.Document.ToArray(), "application/json")
            : Fail(CommonErrors.NotFound);

    [HttpPost]
    [Authorize(Policy = Policies.Admin)]
    [ProducesResponseType<PanelStadiumDetail>(StatusCodes.Status201Created)]
    public async Task<ActionResult<PanelStadiumDetail>> Create(NewStadiumRequest request, CancellationToken cancellationToken) =>
        RespondCreated(await stadiums.CreateAsync(request, cancellationToken));

    [HttpPut("{id:guid}/layout")]
    [Authorize(Policy = Policies.Admin)]
    public async Task<ActionResult<PanelStadiumDetail>> ChangeLayout(
        Guid id, StadiumLayoutChange request, CancellationToken cancellationToken) =>
        Respond(await stadiums.ChangeLayoutAsync(id, request, cancellationToken));

    [HttpPatch("{id:guid}")]
    [Authorize(Policy = Policies.Admin)]
    public async Task<ActionResult<PanelStadiumDetail>> Update(Guid id, StadiumChanges changes, CancellationToken cancellationToken) =>
        Respond(await stadiums.UpdateAsync(id, changes, cancellationToken));
}
