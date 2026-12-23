using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Http;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>The public catalogue and the availability of a pitch.</summary>
[AllowAnonymous]
public sealed class PitchesController(PitchesCatalogueService catalogue, ICurrentUser current) : AppApiController
{
    [HttpGet("areas")]
    public async Task<ActionResult<IReadOnlyList<AreaView>>> Areas(CancellationToken cancellationToken) =>
        Ok(await catalogue.AreasAsync(cancellationToken));

    [HttpGet("pitches")]
    public async Task<ActionResult<Paged<PitchSummary>>> List(
        string? sport, Guid? areaId, bool? indoor, string? q, int? page, int? pageSize, CancellationToken cancellationToken) =>
        Respond(await catalogue.ListAsync(sport, areaId, indoor, q, new PageRequest(page, pageSize), cancellationToken));

    [HttpGet("pitches/{slug}")]
    public async Task<ActionResult<PitchDetail>> Find(string slug, CancellationToken cancellationToken) =>
        Respond(await catalogue.FindAsync(slug, cancellationToken));

    /// <summary>Open to everybody; with a session the caller's own bookings are marked as theirs.</summary>
    [HttpGet("pitches/{id:guid}/availability")]
    public async Task<ActionResult<Availability>> Availability(
        Guid id, DateOnly? from, CancellationToken cancellationToken, int days = 7) =>
        Respond(await catalogue.AvailabilityAsync(id, from, days, current.Id, cancellationToken));
}
