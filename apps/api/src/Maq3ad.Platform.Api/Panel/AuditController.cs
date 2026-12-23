using System.ComponentModel.DataAnnotations;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Http;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Panel;

/// <param name="ActorId">Only this staff member.</param>
/// <param name="Action">One action (<c>customer.view</c>) or everything about a subject (<c>customer</c>).</param>
/// <param name="From">First local day.</param>
/// <param name="To">Last local day, included.</param>
/// <param name="Page">Starts at 1.</param>
/// <param name="PageSize">20 unless given, 100 at most.</param>
public sealed record AuditFilter(
    Guid? ActorId, [StringLength(64)] string? Action, DateOnly? From, DateOnly? To, int? Page, int? PageSize);

/// <summary>Reads the audit log. Nothing on this surface can change or delete an entry.</summary>
public sealed class AuditReader(PlatformDbContext db, IOptions<PlatformOptions> platform)
{
    public async Task<Paged<AuditItem>> ListAsync(AuditFilter filter, CancellationToken cancellationToken)
    {
        var entries = db.AuditEntries.AsNoTracking();
        if (filter.ActorId is { } actor)
        {
            entries = entries.Where(entry => entry.ActorId == actor);
        }

        if (!string.IsNullOrWhiteSpace(filter.Action))
        {
            var action = filter.Action.Trim();
            var prefix = $"{action}.";
            entries = entries.Where(entry => entry.Action == action || entry.Action.StartsWith(prefix));
        }

        var zone = ZonedTime.Zone(platform.Value.TimeZone);
        if (filter.From is { } from)
        {
            var start = ZonedTime.StartOfDay(from, zone);
            entries = entries.Where(entry => entry.At >= start);
        }

        if (filter.To is { } to)
        {
            var end = ZonedTime.EndOfDay(to, zone);
            entries = entries.Where(entry => entry.At < end);
        }

        return await (
            from entry in entries
            join staff in db.Users on entry.ActorId equals staff.Id
            orderby entry.At descending, entry.Id descending
            select new AuditItem(
                entry.Id, entry.At, new AuditActor(staff.Id, staff.Name ?? "", entry.ActorRole), entry.Action,
                new AuditSubject(entry.SubjectKind, entry.SubjectId, entry.SubjectCode), entry.Summary))
            .ToPagedAsync(new PageRequest(filter.Page, filter.PageSize), cancellationToken);
    }
}

[Route("audit")]
[Authorize(Policy = Policies.Admin)]
public sealed class AuditController(AuditReader audit) : PanelApiController
{
    [HttpGet]
    public Task<Paged<AuditItem>> List([FromQuery] AuditFilter filter, CancellationToken cancellationToken) =>
        audit.ListAsync(filter, cancellationToken);
}
