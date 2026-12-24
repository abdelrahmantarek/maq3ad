using System.ComponentModel.DataAnnotations;
using System.Globalization;
using System.Text.RegularExpressions;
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

/// <summary>
/// Reads the audit log. Nothing on this surface can change or delete an entry. The log itself holds ids and instants
/// in UTC; what staff read has the names of today and the times of the platform's own clock.
/// </summary>
public sealed partial class AuditReader(PlatformDbContext db, IOptions<PlatformOptions> platform)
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

        var page = await (
            from entry in entries
            join staff in db.Users on entry.ActorId equals staff.Id
            orderby entry.At descending, entry.Id descending
            select new AuditItem(
                entry.Id, entry.At, new AuditActor(staff.Id, staff.Name ?? "", entry.ActorRole), entry.Action,
                new AuditSubject(entry.SubjectKind, entry.SubjectId, entry.SubjectCode), entry.Summary))
            .ToPagedAsync(new PageRequest(filter.Page, filter.PageSize), cancellationToken);
        var names = await NamesAsync(page.Items, cancellationToken);
        return page.Map(item => item with
        {
            Subject = item.Subject with { Name = names.GetValueOrDefault(item.Id) },
            Summary = item.Summary is null ? null : InLocalTime(item.Summary, zone),
        });
    }

    /// <summary>"2027-01-20 16:00Z" as the clocks of the platform show it.</summary>
    internal static string InLocalTime(string summary, TimeZoneInfo zone) => Instant().Replace(summary, match =>
    {
        if (!DateTimeOffset.TryParseExact(
            match.Value, "yyyy-MM-dd HH:mm'Z'", CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var instant))
        {
            return match.Value;
        }

        var (date, time) = ZonedTime.ToLocal(instant, zone);
        return FormattableString.Invariant($"{date:yyyy-MM-dd} {time:HH\\:mm}");
    });

    [GeneratedRegex(@"\b[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}Z", RegexOptions.CultureInvariant)]
    private static partial Regex Instant();

    /// <summary>The names of what these entries are about, by entry. What is gone, and every customer, has none.</summary>
    private async Task<Dictionary<Guid, Localized>> NamesAsync(IReadOnlyList<AuditItem> items, CancellationToken cancellationToken)
    {
        var names = new Dictionary<Guid, Localized>();
        await AddAsync("match", ids => db.Matches.Where(row => ids.Contains(row.Id))
            .Select(row => new Named(row.Id, new Localized(
                row.HomeTeam.Name.Ar + " × " + row.AwayTeam.Name.Ar, row.HomeTeam.Name.En + " v " + row.AwayTeam.Name.En))));
        await AddAsync("stadium", ids => db.Stadiums.Where(row => ids.Contains(row.Id)).Select(row => new Named(row.Id, row.Name)));
        await AddAsync("pitch", ids => db.Pitches.Where(row => ids.Contains(row.Id)).Select(row => new Named(row.Id, row.Name)));
        await AddAsync("facility", ids => db.Facilities.Where(row => ids.Contains(row.Id)).Select(row => new Named(row.Id, row.Name)));
        await AddAsync("area", ids => db.Areas.Where(row => ids.Contains(row.Id)).Select(row => new Named(row.Id, row.Name)));
        await AddAsync("staff", ids => db.Users.Where(row => ids.Contains(row.Id) && row.StaffRole != null && row.Name != null)
            .Select(row => new Named(row.Id, new Localized(row.Name!, row.Name!))));

        // A block is known by its pitch, which the summary starts with: the block itself may be gone.
        var blocks = items.Where(item => item.Subject.Kind == "pitchBlock" && item.Summary is not null)
            .Select(item => (item.Id, Slug: item.Summary!.Split(' ')[0])).ToList();
        if (blocks.Count > 0)
        {
            var slugs = blocks.Select(block => block.Slug).Distinct().ToList();
            var pitches = await db.Pitches.AsNoTracking().Where(row => slugs.Contains(row.Slug))
                .Select(row => new { row.Slug, row.Name }).ToDictionaryAsync(row => row.Slug, row => row.Name, cancellationToken);
            foreach (var (id, slug) in blocks)
            {
                if (pitches.TryGetValue(slug, out var name))
                {
                    names[id] = name;
                }
            }
        }

        return names;

        async Task AddAsync(string kind, Func<List<Guid>, IQueryable<Named>> query)
        {
            var about = items.Where(item => item.Subject.Kind == kind).ToLookup(item => Guid.Parse(item.Subject.Id), item => item.Id);
            if (about.Count == 0)
            {
                return;
            }

            foreach (var subject in await query([.. about.Select(group => group.Key)]).AsNoTracking().ToListAsync(cancellationToken))
            {
                foreach (var entry in about[subject.Id])
                {
                    names[entry] = subject.Name;
                }
            }
        }
    }

    private sealed record Named(Guid Id, Localized Name);
}

[Route("audit")]
[Authorize(Policy = Policies.Admin)]
public sealed class AuditController(AuditReader audit) : PanelApiController
{
    [HttpGet]
    public Task<Paged<AuditItem>> List([FromQuery] AuditFilter filter, CancellationToken cancellationToken) =>
        audit.ListAsync(filter, cancellationToken);
}
