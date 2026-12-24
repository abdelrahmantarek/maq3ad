using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Http;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Matches;

[AllowAnonymous]
public sealed class MatchesController(MatchesService matches) : AppApiController
{
    [HttpGet("matches")]
    public async Task<ActionResult<Paged<MatchSummary>>> List([FromQuery] MatchQuery query, CancellationToken cancellationToken) =>
        Respond(await matches.ListAsync(query, cancellationToken));

    [HttpGet("matches/{slug}")]
    public async Task<ActionResult<MatchDetail>> Find(string slug, CancellationToken cancellationToken) =>
        await matches.FindAsync(slug, cancellationToken) is { } match ? match : Fail(CommonErrors.NotFound);

    [HttpGet("teams")]
    public Task<IReadOnlyList<TeamInfo>> Teams(CancellationToken cancellationToken) => matches.TeamsAsync(cancellationToken);

    [HttpGet("competitions")]
    public Task<IReadOnlyList<CompetitionInfo>> Competitions(CancellationToken cancellationToken) =>
        matches.CompetitionsAsync(cancellationToken);
}

[AllowAnonymous]
[Route("stadiums")]
public sealed class StadiumsController(PlatformDbContext db, StadiumLayouts layouts) : AppApiController
{
    /// <summary>
    /// The layout document as it is stored. With <c>?v=&lt;version&gt;</c> it is exactly that version, which never
    /// changes, so the answer can be kept for good; without it the one new matches get, for an hour.
    /// </summary>
    [HttpGet("{slug}/layout")]
    public async Task<ActionResult> Layout(string slug, string? v, CancellationToken cancellationToken)
    {
        var current = await db.Stadiums.Where(stadium => stadium.Slug == slug)
            .Select(stadium => new { stadium.LayoutKey, stadium.LayoutVersion })
            .SingleOrDefaultAsync(cancellationToken);
        if (current is null || await layouts.FindAsync(db, current.LayoutKey, v ?? current.LayoutVersion, cancellationToken) is not { } layout)
        {
            return Fail(CommonErrors.NotFound);
        }

        var tag = $"\"{layout.Version}\"";
        Response.Headers.ETag = tag;
        Response.Headers.CacheControl = v is not null ? "public, max-age=31536000, immutable" : "public, max-age=3600";
        return Request.Headers.IfNoneMatch.Contains(tag)
            ? StatusCode(StatusCodes.Status304NotModified)
            : File(layout.Document.ToArray(), "application/json");
    }
}
