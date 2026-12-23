using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Http;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Maq3ad.Platform.Api.Matches;

/// <summary>Every member of staff sees matches and their sales; planning and changing them is for admins.</summary>
[Route("matches")]
public sealed class PanelMatchesController(MatchesPanelService matches, MatchSalesService sales) : PanelApiController
{
    [HttpGet]
    public async Task<ActionResult<Paged<PanelMatch>>> List([FromQuery] MatchQuery query, CancellationToken cancellationToken) =>
        Respond(await matches.ListAsync(query, cancellationToken));

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<PanelMatch>> Find(Guid id, CancellationToken cancellationToken) =>
        Respond(await matches.FindAsync(id, cancellationToken));

    [HttpPost]
    [Authorize(Policy = Policies.Admin)]
    [ProducesResponseType<PanelMatch>(StatusCodes.Status201Created)]
    public async Task<ActionResult<PanelMatch>> Create(NewMatchRequest request, CancellationToken cancellationToken) =>
        RespondCreated(await matches.CreateAsync(request, cancellationToken));

    [HttpPatch("{id:guid}")]
    [Authorize(Policy = Policies.Admin)]
    public async Task<ActionResult<PanelMatch>> Update(Guid id, MatchChanges changes, CancellationToken cancellationToken) =>
        Respond(await matches.UpdateAsync(id, changes, cancellationToken));

    [HttpPost("{id:guid}/cancel")]
    [Authorize(Policy = Policies.Admin)]
    public async Task<ActionResult<PanelMatch>> Cancel(Guid id, CancelMatchRequest request, CancellationToken cancellationToken) =>
        Respond(await matches.CancelAsync(id, request, cancellationToken));

    [HttpGet("{id:guid}/sales")]
    public async Task<ActionResult<MatchSales>> Sales(Guid id, CancellationToken cancellationToken) =>
        await sales.FindAsync(id, cancellationToken) is { } found ? found : Fail(CommonErrors.NotFound);

    [HttpGet("overview")]
    public async Task<ActionResult<MatchesOverview>> Overview(int? days, CancellationToken cancellationToken) =>
        Respond(await sales.OverviewAsync(days, cancellationToken));
}

/// <summary>The lists behind the form of a new match.</summary>
public sealed class PanelCatalogueController(MatchesService matches) : PanelApiController
{
    [HttpGet("teams")]
    public Task<IReadOnlyList<TeamInfo>> Teams(CancellationToken cancellationToken) => matches.TeamsAsync(cancellationToken);

    [HttpGet("competitions")]
    public Task<IReadOnlyList<CompetitionInfo>> Competitions(CancellationToken cancellationToken) =>
        matches.CompetitionsAsync(cancellationToken);

    [HttpGet("stadiums")]
    public Task<IReadOnlyList<PanelStadium>> Stadiums(CancellationToken cancellationToken) => matches.StadiumsAsync(cancellationToken);
}
