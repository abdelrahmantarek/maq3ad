using Maq3ad.Platform.Api.Audit;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Site;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>The pitches: what they are, what they cost and when they open. Bookings that exist keep their price and their time.</summary>
public sealed class PitchesPanelCatalogue(
    PlatformDbContext db, IRequestLedger requests, ICurrentUser current, TimeProvider time, IOptions<PitchesOptions> options,
    PitchTimetable timetable, IAuditLog audit, ISiteCache site)
{
    public async Task<IReadOnlyList<PanelPitch>> ListAsync(CancellationToken cancellationToken)
    {
        var pitches = await PitchesCatalogueService.WithPlace(db.Pitches.AsNoTracking())
            .OrderBy(pitch => pitch.SortOrder).ThenBy(pitch => pitch.Slug).ToListAsync(cancellationToken);
        return [.. pitches.Select(pitch => pitch.ToPanelView(options.Value))];
    }

    /// <summary>A new pitch is on sale at once: in the customers' list and with a page of its own.</summary>
    public async Task<Result<PanelPitch>> CreateAsync(NewPitchRequest request, CancellationToken cancellationToken)
    {
        var checks = new InputChecks()
            .That(request.FacilityId is not null, "facilityId", FieldErrors.Required)
            .BothLanguages(request.Name, "name", CatalogueRules.NameLength)
            .BothLanguages(request.Description, "description", CatalogueRules.DescriptionLength, lines: true)
            .That(request.Sport is not null, "sport", FieldErrors.Required)
            .That(request.Surface is not null, "surface", FieldErrors.Required)
            .That(request.Indoor is not null, "indoor", FieldErrors.Required)
            .That(request.Players is not null, "players", FieldErrors.Required)
            .That(request.PriceMinor is not null, "priceMinor", FieldErrors.Required)
            .That(request.PeakPriceMinor is not null, "peakPriceMinor", FieldErrors.Required)
            .That(request.SlotMinutes is not null, "slotMinutes", FieldErrors.Required)
            .That(request.MaxSlots is not null, "maxSlots", FieldErrors.Required)
            .That(request.OpeningHours is { Count: > 0 }, "openingHours", FieldErrors.Required)
            .RequestId(request.RequestId);
        if (CheckValues(checks, request).Failed(out var invalid))
        {
            return invalid;
        }

        return await db.InTransactionAsync<PanelPitch>(async token =>
        {
            var id = Guid.CreateVersion7(time.Now());
            var claim = await requests.ClaimAsync(current.RequiredId, "panel.pitch.create", request.RequestId,
                RequestIds.Fingerprint(request with { RequestId = null }), id, token);
            if (claim.Failed)
            {
                return claim.Error;
            }

            if (!claim.Value.Replayed)
            {
                var facilityId = request.FacilityId!.Value;
                if (!await db.Facilities.AnyAsync(row => row.Id == facilityId, token))
                {
                    return InputChecks.Fail("facilityId", FieldErrors.Invalid);
                }

                await db.LockCatalogueAsync(token);
                var name = request.Name!.Trimmed();
                var pitch = new Pitch
                {
                    Id = id,
                    Slug = await db.Pitches.FreeSlugAsync(row => row.Slug, CatalogueSlugs.From(name.En, "pitch"), token),
                    FacilityId = facilityId,
                    Name = name,
                    Description = request.Description!.Trimmed(),
                    Sport = request.Sport!,
                    Surface = request.Surface!,
                    Indoor = request.Indoor!.Value,
                    Players = request.Players!.Value,
                    PriceMinor = request.PriceMinor!.Value,
                    PeakPriceMinor = request.PeakPriceMinor!.Value,
                    SlotMinutes = request.SlotMinutes!.Value,
                    MaxSlots = request.MaxSlots!.Value,
                    OpeningHours = InOrder(request.OpeningHours!),
                    PeakRules = request.PeakRules ?? [],
                    SortOrder = (await db.Pitches.MaxAsync(row => (int?)row.SortOrder, token) ?? 0) + 1,
                };
                db.Pitches.Add(pitch);
                await db.SaveChangesAsync(token);
                await audit.RecordAsync("pitch.create", "pitch", id, null, pitch.Slug, token);
                site.Invalidate(SiteCacheTags.Pitches);
            }

            return (await timetable.FindPitchAsync(claim.Value.SubjectId, token))!.ToPanelView(options.Value);
        }, cancellationToken);
    }

    public async Task<Result<PanelPitch>> UpdateAsync(Guid pitchId, PanelPitchUpdate update, CancellationToken cancellationToken)
    {
        var checks = new InputChecks();
        if (update.Name is not null)
        {
            checks.BothLanguages(update.Name, "name", CatalogueRules.NameLength);
        }

        if (update.Description is not null)
        {
            checks.BothLanguages(update.Description, "description", CatalogueRules.DescriptionLength, lines: true);
        }

        checks.That(update.Version is not null, "version", FieldErrors.Required);
        if (CheckValues(checks, update).Failed(out var invalid))
        {
            return invalid;
        }

        return await db.InTransactionAsync<PanelPitch>(async token =>
        {
            // Whoever is booking right now finishes on the old terms; the next one gets the new ones.
            await timetable.LockPitchesAsync([pitchId], token);
            if (await timetable.FindPitchAsync(pitchId, token) is not { } pitch)
            {
                return CommonErrors.NotFound;
            }

            if (pitch.Version != update.Version)
            {
                return CommonErrors.VersionConflict;
            }

            if (update.SlotMinutes is { } length && length != pitch.SlotMinutes && await HasBookingsAsync(pitchId, token))
            {
                return PitchesErrors.PitchHasBookings;
            }

            pitch.Name = update.Name?.Trimmed() ?? pitch.Name;
            pitch.Description = update.Description?.Trimmed() ?? pitch.Description;
            pitch.Sport = update.Sport ?? pitch.Sport;
            pitch.Surface = update.Surface ?? pitch.Surface;
            pitch.Indoor = update.Indoor ?? pitch.Indoor;
            pitch.Players = update.Players ?? pitch.Players;
            pitch.PriceMinor = update.PriceMinor ?? pitch.PriceMinor;
            pitch.PeakPriceMinor = update.PeakPriceMinor ?? pitch.PeakPriceMinor;
            pitch.SlotMinutes = update.SlotMinutes ?? pitch.SlotMinutes;
            pitch.MaxSlots = update.MaxSlots ?? pitch.MaxSlots;
            pitch.Active = update.Active ?? pitch.Active;
            pitch.OpeningHours = update.OpeningHours is null ? pitch.OpeningHours : InOrder(update.OpeningHours);
            pitch.PeakRules = update.PeakRules ?? pitch.PeakRules;

            var changed = db.ChangedNames(pitch);
            if (changed.Count > 0)
            {
                await db.SaveChangesAsync(token);
                await audit.RecordAsync("pitch.update", "pitch", pitch.Id, null, $"{pitch.Slug}: {string.Join(", ", changed)}", token);
                site.Invalidate(SiteCacheTags.Pitches);
            }

            return pitch.ToPanelView(options.Value);
        }, cancellationToken);
    }

    /// <summary>The rules for whatever is given; what has to be given depends on the caller.</summary>
    private static InputChecks CheckValues(InputChecks checks, IPitchFields fields)
    {
        checks
            .That(fields.Sport is null || SportNames.IsKnown(fields.Sport), "sport", FieldErrors.Invalid)
            .That(fields.Surface is null || CatalogueRules.Surfaces.Contains(fields.Surface), "surface", FieldErrors.Invalid)
            .That(fields.Players is null or (>= CatalogueRules.MinPlayers and <= PitchLimits.MaxPlayers), "players", FieldErrors.OutOfRange)
            .That(fields.PriceMinor is null or (> 0 and <= CatalogueRules.MaxPriceMinor), "priceMinor", FieldErrors.OutOfRange)
            .That(fields.PeakPriceMinor is null or (> 0 and <= CatalogueRules.MaxPriceMinor), "peakPriceMinor", FieldErrors.OutOfRange)
            .That(fields.SlotMinutes is null || CatalogueRules.SlotLengths.Contains(fields.SlotMinutes.Value), "slotMinutes", FieldErrors.Invalid)
            .That(fields.MaxSlots is null or (>= 1 and <= CatalogueRules.MaxSlots), "maxSlots", FieldErrors.OutOfRange);
        if (fields.OpeningHours is { } hours && PitchHours.Problem(hours) is { } hoursProblem)
        {
            checks.That(false, "openingHours", PitchesErrors.Timetable(hoursProblem));
        }

        if (fields.PeakRules is { } rules && PitchRules.PeakProblem(rules) is { } rulesProblem)
        {
            checks.That(false, "peakRules", PitchesErrors.Timetable(rulesProblem));
        }

        return checks;
    }

    private static IReadOnlyList<OpeningHours> InOrder(IReadOnlyList<OpeningHours> hours) => [.. hours.OrderBy(day => day.Weekday)];

    /// <summary>
    /// Whether somebody still has time on this pitch. A hold that has run out does not count, even before it is
    /// cleaned up. Call it with the pitch locked: new bookings then wait.
    /// </summary>
    private async Task<bool> HasBookingsAsync(Guid pitchId, CancellationToken cancellationToken)
    {
        var now = time.Now();
        var bookings = await db.PitchBookings.AsNoTracking()
            .Where(booking => booking.PitchId == pitchId && booking.EndsAt > now && PitchBookingStatus.Live.Contains(booking.Status))
            .ToListAsync(cancellationToken);
        return bookings.Any(booking => PitchBookingStatus.Live.Contains(booking.StatusAt(now)));
    }
}
