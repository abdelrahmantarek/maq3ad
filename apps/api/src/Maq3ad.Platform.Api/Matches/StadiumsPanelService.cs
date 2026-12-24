using System.Text.Json;
using Maq3ad.Platform.Api.Audit;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Site;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Matches;

/// <summary>
/// What staff do with stadiums. A layout is never changed: an edit adds a version, which matches planned from then on
/// use. The existing ones stay where they are.
/// </summary>
public sealed class StadiumsPanelService(
    PlatformDbContext db,
    StadiumLayouts layouts,
    IRequestLedger requests,
    IAuditLog audit,
    ISiteCache site,
    ICurrentUser current,
    IOptions<PlatformOptions> platform,
    TimeProvider time)
{
    private const string Subject = "stadium";

    public async Task<IReadOnlyList<PanelStadium>> ListAsync(CancellationToken cancellationToken)
    {
        var stadiums = await Stadiums.OrderBy(row => row.Slug).ToListAsync(cancellationToken);
        var upcoming = await Upcoming.GroupBy(match => match.StadiumId)
            .Select(group => new { group.Key, Count = group.Count() })
            .ToDictionaryAsync(group => group.Key, group => group.Count, cancellationToken);
        var described = new List<PanelStadium>(stadiums.Count);
        foreach (var stadium in stadiums)
        {
            var layout = await layouts.GetAsync(db, stadium.LayoutKey, stadium.LayoutVersion, cancellationToken);
            described.Add(Describe(stadium, layout, upcoming.GetValueOrDefault(stadium.Id)));
        }

        return described;
    }

    public async Task<PanelStadiumDetail?> FindAsync(Guid stadiumId, CancellationToken cancellationToken)
    {
        if (await Stadiums.SingleOrDefaultAsync(row => row.Id == stadiumId, cancellationToken) is not { } stadium)
        {
            return null;
        }

        var layout = await layouts.GetAsync(db, stadium.LayoutKey, stadium.LayoutVersion, cancellationToken);
        var design = await db.StadiumLayoutDocuments
            .Where(row => row.Key == stadium.LayoutKey && row.Version == stadium.LayoutVersion)
            .Select(row => row.Design).SingleAsync(cancellationToken);
        var upcoming = await Upcoming.Where(match => match.StadiumId == stadiumId).GroupBy(match => match.LayoutVersion)
            .Select(group => new { group.Key, Count = group.Count() })
            .ToDictionaryAsync(group => group.Key, group => group.Count, cancellationToken);
        var versions = await (
            from version in db.StadiumLayoutVersions
            where version.Key == stadium.LayoutKey
            join user in db.Users on version.CreatedBy equals user.Id into creators
            from creator in creators.DefaultIfEmpty()
            orderby version.CreatedAt descending, version.Version
            select new { version.Version, version.SeatCount, version.CreatedAt, CreatedBy = creator == null ? null : creator.Name })
            .ToListAsync(cancellationToken);
        return new PanelStadiumDetail(
            Describe(stadium, layout, upcoming.Values.Sum()),
            design is null ? null : JsonElement.Parse(design),
            JsonElement.Parse(layout.Document.Span),
            [
                .. versions.Select(version => new PanelLayoutVersion(
                    version.Version, version.SeatCount, version.CreatedAt, version.CreatedBy, upcoming.GetValueOrDefault(version.Version))),
            ]);
    }

    /// <summary>One version of this stadium's layout, current or earlier.</summary>
    public async Task<StadiumLayout?> LayoutAsync(Guid stadiumId, string version, CancellationToken cancellationToken)
    {
        var key = await db.Stadiums.Where(row => row.Id == stadiumId).Select(row => row.LayoutKey).SingleOrDefaultAsync(cancellationToken);
        return key is null ? null : await layouts.FindAsync(db, key, version, cancellationToken);
    }

    public async Task<Result<PanelStadiumDetail>> CreateAsync(NewStadiumRequest request, CancellationToken cancellationToken)
    {
        var checks = new InputChecks().RequestId(request.RequestId);
        StadiumRules.CheckName(checks, request.Name, "name");
        StadiumRules.CheckName(checks, request.City, "city");
        StadiumRules.Check(checks, request);
        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        var now = time.Now();
        var (name, city) = (Trim(request.Name!), Trim(request.City!));
        var stadiumId = Guid.CreateVersion7(now);
        var created = await db.InTransactionAsync<Guid>(async token =>
        {
            var claim = await requests.ClaimAsync(
                current.RequiredId, "panel.stadium.create", request.RequestId, RequestIds.Fingerprint(request with { RequestId = null }), stadiumId, token);
            if (claim.Failed)
            {
                return claim.Error;
            }

            if (claim.Value.Replayed)
            {
                return claim.Value.SubjectId;
            }

            await db.LockProgrammeAsync(token);
            var slug = await FreeSlugAsync(name.En, token);
            var layout = StadiumDocument.Create(slug, request);
            AddVersion(layout, request, now);
            var stadium = new Stadium
            {
                Id = stadiumId,
                Slug = slug,
                Name = name,
                City = city,
                TimeZone = platform.Value.TimeZone,
                LayoutKey = layout.Key,
                LayoutVersion = layout.Version,
                SeatCount = layout.SeatCount,
            };
            CopyCategories(stadium, request);
            db.Stadiums.Add(stadium);
            await db.SaveChangesAsync(token);
            await audit.RecordAsync(
                "stadium.create", Subject, stadiumId, summary: $"{slug}: {layout.Version}, {Seats(layout)}", cancellationToken: token);
            return stadiumId;
        }, cancellationToken);
        return created.Failed ? created.Error : (await FindAsync(created.Value, cancellationToken))!;
    }

    public async Task<Result<PanelStadiumDetail>> ChangeLayoutAsync(
        Guid stadiumId, StadiumLayoutChange request, CancellationToken cancellationToken)
    {
        var checks = new InputChecks().That(request.Version is not null, "version", FieldErrors.Required);
        StadiumRules.Check(checks, request);
        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        var changed = await db.InTransactionAsync(async token =>
        {
            var found = await LockAsync(stadiumId, request.Version!.Value, token);
            if (found.Failed)
            {
                return found.Error;
            }

            var stadium = found.Value;
            var layout = StadiumDocument.Create(stadium.LayoutKey, request);
            var known = await db.StadiumLayoutVersions.Include(row => row.Categories)
                .SingleOrDefaultAsync(row => row.Key == layout.Key && row.Version == layout.Version, token);
            var renamed = known is not null && Rename(known, request);
            var previous = stadium.LayoutVersion;
            if (previous == layout.Version && !renamed)
            {
                return Result.Ok;
            }

            if (known is null)
            {
                AddVersion(layout, request, time.Now());
            }

            stadium.LayoutVersion = layout.Version;
            stadium.SeatCount = layout.SeatCount;
            CopyCategories(stadium, request);
            // Names and colours are rows of their own; the stadium has to count as changed as well.
            db.Entry(stadium).Property(row => row.Version).IsModified = true;
            await db.SaveChangesAsync(token);
            await audit.RecordAsync(
                "stadium.layout", Subject, stadiumId,
                summary: previous == layout.Version
                    ? $"{stadium.Slug}: names and colours of {layout.Version}, {Seats(layout)}"
                    : $"{stadium.Slug}: {previous} to {layout.Version}, {Seats(layout)}",
                cancellationToken: token);
            if (renamed)
            {
                await RefreshSiteAsync(stadiumId, layout.Version, token);
            }

            return Result.Ok;
        }, cancellationToken);
        return changed.Failed ? changed.Error : (await FindAsync(stadiumId, cancellationToken))!;
    }

    public async Task<Result<PanelStadiumDetail>> UpdateAsync(Guid stadiumId, StadiumChanges changes, CancellationToken cancellationToken)
    {
        var checks = new InputChecks().That(changes.Version is not null, "version", FieldErrors.Required);
        if (changes.Name is not null)
        {
            StadiumRules.CheckName(checks, changes.Name, "name");
        }

        if (changes.City is not null)
        {
            StadiumRules.CheckName(checks, changes.City, "city");
        }

        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        var updated = await db.InTransactionAsync(async token =>
        {
            var found = await LockAsync(stadiumId, changes.Version!.Value, token);
            if (found.Failed)
            {
                return found.Error;
            }

            var stadium = found.Value;
            var (name, city) = (Trim(changes.Name ?? stadium.Name), Trim(changes.City ?? stadium.City));
            var facts = new List<string>();
            if (name != stadium.Name)
            {
                facts.Add("name");
                stadium.Name = name;
            }

            if (city != stadium.City)
            {
                facts.Add("city");
                stadium.City = city;
            }

            // Matches show both. Whether new ones may be planned here is nobody's business but the staff's.
            var shown = facts.Count > 0;
            if (changes.Active is { } active && active != stadium.Active)
            {
                facts.Add(active ? "active again" : "no new matches");
                stadium.Active = active;
            }

            if (facts.Count == 0)
            {
                return Result.Ok;
            }

            await db.SaveChangesAsync(token);
            await audit.RecordAsync(
                "stadium.update", Subject, stadiumId, summary: $"{stadium.Slug}: {string.Join(", ", facts)}", cancellationToken: token);
            if (shown)
            {
                await RefreshSiteAsync(stadiumId, layoutVersion: null, token);
            }

            return Result.Ok;
        }, cancellationToken);
        return updated.Failed ? updated.Error : (await FindAsync(stadiumId, cancellationToken))!;
    }

    private IQueryable<Stadium> Stadiums => db.Stadiums.AsNoTracking().Include(row => row.Layout).ThenInclude(layout => layout.Categories);

    /// <summary>Matches that are neither cancelled nor over.</summary>
    private IQueryable<Match> Upcoming
    {
        get
        {
            var started = time.Now().AddMinutes(-MatchesRules.MatchMinutes);
            return db.Matches.Where(match => match.CancelledAt == null && match.KickoffAt > started);
        }
    }

    /// <summary>The stadium, while nobody else plans matches or changes stadiums.</summary>
    private async Task<Result<Stadium>> LockAsync(Guid stadiumId, int version, CancellationToken cancellationToken)
    {
        await db.LockProgrammeAsync(cancellationToken);
        var stadium = await db.Stadiums.Include(row => row.Categories).SingleOrDefaultAsync(row => row.Id == stadiumId, cancellationToken);
        return stadium is null ? CommonErrors.NotFound
            : stadium.Version != version ? CommonErrors.VersionConflict
            : stadium;
    }

    private async Task<string> FreeSlugAsync(string name, CancellationToken cancellationToken)
    {
        var taken = await db.Stadiums.Select(row => row.Slug)
            .Union(db.StadiumLayoutVersions.Select(row => row.Key)).ToListAsync(cancellationToken);
        return StadiumRules.Slug(name, taken.ToHashSet());
    }

    private void AddVersion(StadiumLayout layout, StadiumDraft draft, DateTimeOffset now)
    {
        var version = new StadiumLayoutVersion
        {
            Key = layout.Key,
            Version = layout.Version,
            SeatCount = layout.SeatCount,
            SellableSeats = layout.SellableSeats,
            CreatedAt = now,
            CreatedBy = current.RequiredId,
        };
        version.Categories.AddRange(draft.Categories!.Select(category => new StadiumLayoutCategory
        {
            CategoryId = category!.Id!.Value, Name = Trim(category.Name!), Color = Color(category),
        }));
        db.StadiumLayoutVersions.Add(version);
        db.StadiumLayoutDocuments.Add(new StadiumLayoutDocument
        {
            Key = layout.Key, Version = layout.Version, Document = layout.Document.ToArray(), Design = StadiumRules.CleanDesign(draft.Design!.Value),
        });
    }

    /// <summary>Takes over names and colours. The ids are the same, or it would be another version.</summary>
    private static bool Rename(StadiumLayoutVersion version, StadiumDraft draft)
    {
        var changed = false;
        foreach (var category in version.Categories)
        {
            var sent = draft.Categories!.Single(candidate => candidate!.Id == category.CategoryId)!;
            var (name, color) = (Trim(sent.Name!), Color(sent));
            changed |= name != category.Name || color != category.Color;
            (category.Name, category.Color) = (name, color);
        }

        return changed;
    }

    /// <summary>See <see cref="Stadium.Categories"/>.</summary>
    private static void CopyCategories(Stadium stadium, StadiumDraft draft)
    {
        stadium.Categories.RemoveAll(row => draft.Categories!.All(category => category!.Id != row.CategoryId));
        foreach (var category in draft.Categories!)
        {
            if (stadium.Categories.Find(row => row.CategoryId == category!.Id) is { } known)
            {
                (known.Name, known.Color) = (Trim(category!.Name!), Color(category));
            }
            else
            {
                stadium.Categories.Add(new SeatCategory { CategoryId = category!.Id!.Value, Name = Trim(category.Name!), Color = Color(category) });
            }
        }
    }

    /// <summary>The pages of the matches here, or only of those on one version, show something that has changed.</summary>
    private async Task RefreshSiteAsync(Guid stadiumId, string? layoutVersion, CancellationToken cancellationToken)
    {
        var slugs = await db.Matches
            .Where(match => match.StadiumId == stadiumId && (layoutVersion == null || match.LayoutVersion == layoutVersion))
            .Select(match => match.Slug).ToListAsync(cancellationToken);
        if (slugs.Count > 0)
        {
            site.Invalidate([SiteCacheTags.Matches, .. slugs.Select(SiteCacheTags.Match)]);
        }
    }

    private static PanelStadium Describe(Stadium stadium, StadiumLayout layout, int upcomingMatches) => new(
        stadium.Id, stadium.Slug, stadium.Name, stadium.City, stadium.TimeZone,
        [
            .. stadium.Layout.Categories.OrderBy(category => category.CategoryId).Select(category => new PanelSeatCategory(
                category.CategoryId, category.Name, category.Color, layout.SeatsByCategory.GetValueOrDefault(category.CategoryId))),
        ],
        layout.Version, layout.SeatCount, layout.SellableSeats, stadium.Active, upcomingMatches, stadium.Version);

    private static string Seats(StadiumLayout layout) => layout.SeatCount == layout.SellableSeats
        ? $"{layout.SeatCount} seats"
        : $"{layout.SeatCount} seats, {layout.SeatCount - layout.SellableSeats} closed";

    private static Localized Trim(Localized text) => new(text.Ar.Trim(), text.En.Trim());

    private static string Color(DraftCategory category) => category.Color!.ToLowerInvariant();
}
