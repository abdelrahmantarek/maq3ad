using Maq3ad.Platform.Api.Audit;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Site;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>
/// Where the pitches are: areas and the facilities in them. Their slugs never change and nothing here is deleted, so
/// addresses and bookings that point to them stay good.
/// </summary>
public sealed class PitchesPanelPlaces(
    PlatformDbContext db, IRequestLedger requests, ICurrentUser current, TimeProvider time, IOptions<PlatformOptions> platform,
    IAuditLog audit, ISiteCache site)
{
    public async Task<IReadOnlyList<AreaView>> AreasAsync(CancellationToken cancellationToken)
    {
        var areas = await db.Areas.AsNoTracking().OrderBy(area => area.SortOrder).ThenBy(area => area.Slug).ToListAsync(cancellationToken);
        return [.. areas.Select(area => area.ToView())];
    }

    public async Task<IReadOnlyList<FacilityView>> FacilitiesAsync(CancellationToken cancellationToken)
    {
        var facilities = await db.Facilities.AsNoTracking().Include(facility => facility.Area)
            .OrderBy(facility => facility.SortOrder).ThenBy(facility => facility.Slug).ToListAsync(cancellationToken);
        return [.. facilities.Select(facility => facility.ToView())];
    }

    public async Task<Result<AreaView>> CreateAreaAsync(NewAreaRequest request, CancellationToken cancellationToken)
    {
        var checks = new InputChecks()
            .BothLanguages(request.Name, "name", CatalogueRules.AreaNameLength)
            .BothLanguages(request.City, "city", CatalogueRules.CityLength)
            .RequestId(request.RequestId);
        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        var (name, city) = (request.Name!.Trimmed(), request.City!.Trimmed());
        return await db.InTransactionAsync<AreaView>(async token =>
        {
            var id = Guid.CreateVersion7(time.Now());
            var claim = await requests.ClaimAsync(
                current.RequiredId, "panel.area.create", request.RequestId, RequestIds.Fingerprint(name, city), id, token);
            if (claim.Failed)
            {
                return claim.Error;
            }

            if (!claim.Value.Replayed)
            {
                await db.LockCatalogueAsync(token);
                var area = new Area
                {
                    Id = id,
                    Slug = await db.Areas.FreeSlugAsync(row => row.Slug, CatalogueSlugs.From(name.En, "area"), token),
                    Name = name,
                    City = city,
                    SortOrder = (await db.Areas.MaxAsync(row => (int?)row.SortOrder, token) ?? 0) + 1,
                };
                db.Areas.Add(area);
                await db.SaveChangesAsync(token);
                await audit.RecordAsync("area.create", "area", id, null, area.Slug, token);
                site.Invalidate(SiteCacheTags.Pitches);
            }

            return (await db.Areas.AsNoTracking().SingleAsync(row => row.Id == claim.Value.SubjectId, token)).ToView();
        }, cancellationToken);
    }

    public async Task<Result<AreaView>> UpdateAreaAsync(Guid areaId, AreaChanges changes, CancellationToken cancellationToken)
    {
        var checks = new InputChecks();
        if (changes.Name is not null)
        {
            checks.BothLanguages(changes.Name, "name", CatalogueRules.AreaNameLength);
        }

        if (changes.City is not null)
        {
            checks.BothLanguages(changes.City, "city", CatalogueRules.CityLength);
        }

        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        return await db.InTransactionAsync<AreaView>(async token =>
        {
            await db.LockCatalogueAsync(token);
            if (await db.Areas.SingleOrDefaultAsync(row => row.Id == areaId, token) is not { } area)
            {
                return CommonErrors.NotFound;
            }

            area.Name = changes.Name?.Trimmed() ?? area.Name;
            area.City = changes.City?.Trimmed() ?? area.City;
            await SaveAsync("area", area, area.Id, area.Slug, token);
            return area.ToView();
        }, cancellationToken);
    }

    public async Task<Result<FacilityView>> CreateFacilityAsync(NewFacilityRequest request, CancellationToken cancellationToken)
    {
        var checks = new InputChecks()
            .BothLanguages(request.Name, "name", CatalogueRules.NameLength)
            .BothLanguages(request.Address, "address", CatalogueRules.AddressLength)
            .That(request.AreaId is not null, "areaId", FieldErrors.Required)
            .KnownAmenities(request.Amenities)
            .RequestId(request.RequestId);
        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        var (name, address, areaId) = (request.Name!.Trimmed(), request.Address!.Trimmed(), request.AreaId!.Value);
        var amenities = CatalogueRules.InOrder(request.Amenities ?? []);
        return await db.InTransactionAsync<FacilityView>(async token =>
        {
            var id = Guid.CreateVersion7(time.Now());
            var claim = await requests.ClaimAsync(current.RequiredId, "panel.facility.create", request.RequestId,
                RequestIds.Fingerprint(name, address, areaId, amenities), id, token);
            if (claim.Failed)
            {
                return claim.Error;
            }

            if (!claim.Value.Replayed)
            {
                if (!await db.Areas.AnyAsync(row => row.Id == areaId, token))
                {
                    return InputChecks.Fail("areaId", FieldErrors.Invalid);
                }

                await db.LockCatalogueAsync(token);
                var facility = new Facility
                {
                    Id = id,
                    Slug = await db.Facilities.FreeSlugAsync(row => row.Slug, CatalogueSlugs.From(name.En, "facility"), token),
                    Name = name,
                    Address = address,
                    AreaId = areaId,
                    TimeZone = platform.Value.TimeZone,
                    Amenities = amenities,
                    SortOrder = (await db.Facilities.MaxAsync(row => (int?)row.SortOrder, token) ?? 0) + 1,
                };
                db.Facilities.Add(facility);
                await db.SaveChangesAsync(token);
                await audit.RecordAsync("facility.create", "facility", id, null, facility.Slug, token);
                site.Invalidate(SiteCacheTags.Pitches);
            }

            return await ViewAsync(claim.Value.SubjectId, token);
        }, cancellationToken);
    }

    public async Task<Result<FacilityView>> UpdateFacilityAsync(Guid facilityId, FacilityChanges changes, CancellationToken cancellationToken)
    {
        var checks = new InputChecks().KnownAmenities(changes.Amenities);
        if (changes.Name is not null)
        {
            checks.BothLanguages(changes.Name, "name", CatalogueRules.NameLength);
        }

        if (changes.Address is not null)
        {
            checks.BothLanguages(changes.Address, "address", CatalogueRules.AddressLength);
        }

        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        return await db.InTransactionAsync<FacilityView>(async token =>
        {
            await db.LockCatalogueAsync(token);
            if (await db.Facilities.SingleOrDefaultAsync(row => row.Id == facilityId, token) is not { } facility)
            {
                return CommonErrors.NotFound;
            }

            if (changes.AreaId is { } areaId && !await db.Areas.AnyAsync(row => row.Id == areaId, token))
            {
                return InputChecks.Fail("areaId", FieldErrors.Invalid);
            }

            facility.Name = changes.Name?.Trimmed() ?? facility.Name;
            facility.Address = changes.Address?.Trimmed() ?? facility.Address;
            facility.AreaId = changes.AreaId ?? facility.AreaId;
            facility.Amenities = changes.Amenities is null ? facility.Amenities : CatalogueRules.InOrder(changes.Amenities);
            await SaveAsync("facility", facility, facility.Id, facility.Slug, token);
            return await ViewAsync(facilityId, token);
        }, cancellationToken);
    }

    /// <summary>Saves, records and announces a change; what is the same as before is none.</summary>
    private async Task SaveAsync(string kind, object row, Guid id, string slug, CancellationToken cancellationToken)
    {
        var changed = db.ChangedNames(row);
        if (changed.Count > 0)
        {
            await db.SaveChangesAsync(cancellationToken);
            await audit.RecordAsync($"{kind}.update", kind, id, null, $"{slug}: {string.Join(", ", changed)}", cancellationToken);
            site.Invalidate(SiteCacheTags.Pitches);
        }
    }

    private async Task<FacilityView> ViewAsync(Guid facilityId, CancellationToken cancellationToken) =>
        (await db.Facilities.AsNoTracking().Include(row => row.Area).SingleAsync(row => row.Id == facilityId, cancellationToken)).ToView();
}
