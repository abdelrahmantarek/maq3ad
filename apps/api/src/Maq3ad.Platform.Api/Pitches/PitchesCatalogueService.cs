using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>What anybody may see: areas, pitches and which slots are free.</summary>
public sealed class PitchesCatalogueService(PlatformDbContext db, TimeProvider time, IOptions<PitchesOptions> options)
{
    /// <summary>Dates outside of these years are typing mistakes, not calendars.</summary>
    private static readonly DateOnly FirstDate = new(2020, 1, 1);
    private static readonly DateOnly LastDate = new(2100, 1, 1);

    public static bool IsReasonable(DateOnly date) => date >= FirstDate && date <= LastDate;

    public async Task<IReadOnlyList<AreaView>> AreasAsync(CancellationToken cancellationToken)
    {
        var areas = await db.Areas.AsNoTracking().OrderBy(area => area.SortOrder).ThenBy(area => area.Slug).ToListAsync(cancellationToken);
        return [.. areas.Select(area => area.ToView())];
    }

    public async Task<Result<Paged<PitchSummary>>> ListAsync(
        string? sport, Guid? areaId, bool? indoor, string? search, PageRequest page, CancellationToken cancellationToken)
    {
        if (sport is not null && !SportNames.IsKnown(sport))
        {
            return InputChecks.Fail("sport", FieldErrors.Invalid);
        }

        var pitches = await WithPlace(db.Pitches.AsNoTracking())
            .Where(pitch => pitch.Active
                && (sport == null || pitch.Sport == sport)
                && (areaId == null || pitch.Facility!.AreaId == areaId)
                && (indoor == null || pitch.Indoor == indoor))
            .OrderBy(pitch => pitch.SortOrder).ThenBy(pitch => pitch.Slug)
            .ToListAsync(cancellationToken);

        // The catalogue is small, and Arabic spelling variants are folded here rather than in SQL.
        var words = SearchText.Fold(search).Split(' ', StringSplitOptions.RemoveEmptyEntries);
        var found = pitches.Where(pitch =>
        {
            var names = SearchText.Fold(string.Join(' ',
                pitch.Name.Ar, pitch.Name.En, pitch.Facility!.Name.Ar, pitch.Facility.Name.En));
            return words.All(names.Contains);
        }).ToList();
        return found.ToPaged(page).Map(pitch => pitch.ToSummary(options.Value));
    }

    public async Task<Result<PitchDetail>> FindAsync(string slug, CancellationToken cancellationToken)
    {
        var pitch = await WithPlace(db.Pitches.AsNoTracking())
            .SingleOrDefaultAsync(row => row.Slug == slug && row.Active, cancellationToken);
        return pitch is null ? CommonErrors.NotFound : pitch.ToDetail(options.Value, time.Now());
    }

    /// <summary>
    /// The slots of a pitch per day. Says only that a slot is taken, never by whom; the caller's own bookings are
    /// marked as theirs. Slots further ahead than can be booked are shown as blocked.
    /// </summary>
    public async Task<Result<Availability>> AvailabilityAsync(
        Guid pitchId, DateOnly? from, int days, Guid? customerId, CancellationToken cancellationToken)
    {
        if (days is < 1 or > PitchLimits.MaxAvailabilityDays)
        {
            return InputChecks.Fail("days", FieldErrors.OutOfRange);
        }

        if (from is { } date && !IsReasonable(date))
        {
            return InputChecks.Fail("from", FieldErrors.OutOfRange);
        }

        var pitch = await WithPlace(db.Pitches.AsNoTracking())
            .SingleOrDefaultAsync(row => row.Id == pitchId && row.Active, cancellationToken);
        if (pitch is null)
        {
            return CommonErrors.NotFound;
        }

        var now = time.Now();
        var terms = pitch.TermsUnder(options.Value);
        var first = from ?? ZonedTime.LocalDate(now, terms.Zone);
        var lastBookable = PitchRules.LastBookableDate(now, options.Value.BookAheadDays, terms.Zone);
        var calendar = Enumerable.Range(0, days)
            .Select(offset => first.AddDays(offset))
            .Select(day => (Date: day, Slots: PitchRules.SlotsOn(day, terms)))
            .ToList();
        var start = ZonedTime.StartOfDay(first, terms.Zone);
        var end = calendar.SelectMany(day => day.Slots).Select(slot => slot.Time.EndsAt).DefaultIfEmpty(start).Max();
        var taken = await (
            from occupancy in db.PitchOccupancies.AsNoTracking()
            where occupancy.PitchId == pitchId && occupancy.StartsAt < end && occupancy.EndsAt > start
            join booking in db.PitchBookings.AsNoTracking() on occupancy.BookingId equals booking.Id into bookings
            from booking in bookings.DefaultIfEmpty()
            select new { occupancy.StartsAt, occupancy.EndsAt, Booking = booking }).ToListAsync(cancellationToken);
        // A hold whose time has run out does not stand in anybody's way, even before it is cleaned up.
        var live = taken.Where(row => row.Booking is null || row.Booking.StatusAt(now) != PitchBookingStatus.Expired).ToList();

        return new Availability(pitch.Id, pitch.Facility!.TimeZone,
            [.. calendar.Select(day => new AvailabilityDay(day.Date, (int)day.Date.DayOfWeek, day.Slots.Count == 0,
                [.. day.Slots.Select(slot => new Slot(
                    slot.Time.StartsAt, slot.Time.EndsAt, slot.Time.LocalStart, slot.Time.LocalEnd,
                    StatusOf(slot.Time, day.Date), slot.Peak,
                    slot.Price.PriceMinor, slot.Price.FeeMinor, slot.Price.TotalMinor))]))],
            now);

        string StatusOf(SlotTime slot, DateOnly date)
        {
            if (slot.StartsAt <= now)
            {
                return SlotStatus.Past;
            }

            var holders = live.Where(row => row.StartsAt < slot.EndsAt && row.EndsAt > slot.StartsAt).ToList();
            return holders.Any(row => row.Booking is null) || (holders.Count == 0 && date > lastBookable) ? SlotStatus.Blocked
                : holders.Count == 0 ? SlotStatus.Free
                : customerId is not null && holders.Any(row => row.Booking!.CustomerId == customerId) ? SlotStatus.Mine
                : SlotStatus.Taken;
        }
    }

    internal static IQueryable<Pitch> WithPlace(IQueryable<Pitch> pitches) =>
        pitches.Include(pitch => pitch.Facility).ThenInclude(facility => facility!.Area);
}
