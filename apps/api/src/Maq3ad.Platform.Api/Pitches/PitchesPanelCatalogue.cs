using Maq3ad.Platform.Api.Audit;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Site;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>Prices, opening hours and whether a pitch is on sale. Bookings that exist keep their price and their time.</summary>
public sealed class PitchesPanelCatalogue(
    PlatformDbContext db, IOptions<PitchesOptions> options, PitchTimetable timetable, IAuditLog audit, ISiteCache site)
{
    /// <summary>Catches a price typed with too many zeros and keeps every total far from overflowing.</summary>
    private const long MaxPriceMinor = 100_000_00;

    public async Task<IReadOnlyList<FacilityView>> FacilitiesAsync(CancellationToken cancellationToken)
    {
        var facilities = await db.Facilities.AsNoTracking().Include(facility => facility.Area)
            .OrderBy(facility => facility.SortOrder).ThenBy(facility => facility.Slug).ToListAsync(cancellationToken);
        return [.. facilities.Select(facility => facility.ToView())];
    }

    public async Task<IReadOnlyList<PanelPitch>> ListAsync(CancellationToken cancellationToken)
    {
        var pitches = await PitchesCatalogueService.WithPlace(db.Pitches.AsNoTracking())
            .OrderBy(pitch => pitch.SortOrder).ThenBy(pitch => pitch.Slug).ToListAsync(cancellationToken);
        return [.. pitches.Select(pitch => pitch.ToPanelView(options.Value))];
    }

    public async Task<Result<PanelPitch>> UpdateAsync(Guid pitchId, PanelPitchUpdate update, CancellationToken cancellationToken)
    {
        var checks = new InputChecks()
            .That(update.PriceMinor is null or (> 0 and <= MaxPriceMinor), "priceMinor", FieldErrors.OutOfRange)
            .That(update.PeakPriceMinor is null or (> 0 and <= MaxPriceMinor), "peakPriceMinor", FieldErrors.OutOfRange)
            .That(update.Version is not null, "version", FieldErrors.Required);
        if (update.OpeningHours is { } hours && PitchHours.Problem(hours) is { } hoursProblem)
        {
            checks.That(false, "openingHours", PitchesErrors.Timetable(hoursProblem));
        }

        if (update.PeakRules is { } rules && PitchRules.PeakProblem(rules) is { } rulesProblem)
        {
            checks.That(false, "peakRules", PitchesErrors.Timetable(rulesProblem));
        }

        if (checks.Failed(out var invalid))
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

            pitch.PriceMinor = update.PriceMinor ?? pitch.PriceMinor;
            pitch.PeakPriceMinor = update.PeakPriceMinor ?? pitch.PeakPriceMinor;
            pitch.Active = update.Active ?? pitch.Active;
            pitch.OpeningHours = update.OpeningHours is null ? pitch.OpeningHours : [.. update.OpeningHours.OrderBy(day => day.Weekday)];
            pitch.PeakRules = update.PeakRules ?? pitch.PeakRules;

            var changed = db.Entry(pitch).Properties.Where(property => property.IsModified).Select(property => property.Metadata.Name).ToList();
            if (changed.Count > 0)
            {
                await db.SaveChangesAsync(token);
                await audit.RecordAsync("pitch.update", "pitch", pitch.Id, null, $"{pitch.Slug}: {string.Join(", ", changed)}", token);
                site.Invalidate(SiteCacheTags.Pitches);
            }

            return pitch.ToPanelView(options.Value);
        }, cancellationToken);
    }
}
