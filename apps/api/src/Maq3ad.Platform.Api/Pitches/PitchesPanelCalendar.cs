using System.Globalization;
using System.Linq.Expressions;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>What staff see of the calendar: a day or a week, a month at a glance, search and the overview.</summary>
public sealed class PitchesPanelCalendar(PlatformDbContext db, TimeProvider time, IOptions<PitchesOptions> options)
{
    private const string FallbackZone = "Africa/Cairo";

    private static readonly string[] Ended = [PitchBookingStatus.Cancelled, PitchBookingStatus.Expired];

    public async Task<Result<PanelCalendar>> CalendarAsync(
        DateOnly? from, int days, Guid? facilityId, Guid? pitchId, bool includeEnded, CancellationToken cancellationToken)
    {
        if (days is not (1 or 7))
        {
            return InputChecks.Fail("days", FieldErrors.OutOfRange);
        }

        if (from is { } date && !PitchesCatalogueService.IsReasonable(date))
        {
            return InputChecks.Fail("from", FieldErrors.OutOfRange);
        }

        var pitches = await PitchesAsync(facilityId, pitchId, cancellationToken);
        var now = time.Now();
        var timeZone = ZoneOf(pitches);
        var zone = ZonedTime.Zone(timeZone);
        var first = from ?? ZonedTime.LocalDate(now, zone);
        var (start, end) = (ZonedTime.StartOfDay(first, zone), ZonedTime.StartOfDay(first.AddDays(days), zone));
        var ids = pitches.Select(pitch => pitch.Id).ToList();
        var bookings = await db.PitchBookings.AsNoTracking()
            .Where(row => ids.Contains(row.PitchId) && row.StartsAt < end && row.EndsAt > start
                && (includeEnded || !Ended.Contains(row.Status)))
            .OrderBy(row => row.StartsAt).ThenBy(row => row.Id)
            .ToListAsync(cancellationToken);
        var blocks = await db.PitchBlocks.AsNoTracking()
            .Where(row => ids.Contains(row.PitchId) && row.StartsAt < end && row.EndsAt > start)
            .OrderBy(row => row.StartsAt).ThenBy(row => row.Id)
            .ToListAsync(cancellationToken);

        return new PanelCalendar(
            timeZone,
            first,
            days,
            now,
            [.. pitches.Select(pitch => new PanelResource(
                pitch.Id, pitch.Name, pitch.Facility!.Name, pitch.Sport, pitch.Active, pitch.SlotMinutes,
                [.. Enumerable.Range(0, days).Select(first.AddDays).Select(day =>
                {
                    var hours = PitchHours.ForWeekday(pitch.OpeningHours, (int)day.DayOfWeek);
                    return new ResourceHours(day, hours?.Opens, hours?.Closes);
                })]))],
            // A hold that ran out a moment ago is already gone, even if its row says otherwise.
            [.. bookings.Select(booking => booking.ToEvent(now)).Where(row => includeEnded || !Ended.Contains(row.Status))],
            [.. blocks.Select(block => block.ToView())]);
    }

    public async Task<Result<PanelMonth>> MonthAsync(
        string? month, Guid? facilityId, Guid? pitchId, CancellationToken cancellationToken)
    {
        if (!DateOnly.TryParseExact($"{month}-01", "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var first)
            || !PitchesCatalogueService.IsReasonable(first))
        {
            return InputChecks.Fail("month", FieldErrors.Invalid);
        }

        var pitches = await PitchesAsync(facilityId, pitchId, cancellationToken);
        var timeZone = ZoneOf(pitches);
        var zone = ZonedTime.Zone(timeZone);
        var (start, end) = (ZonedTime.StartOfDay(first, zone), ZonedTime.StartOfDay(first.AddMonths(1), zone));
        var ids = pitches.Select(pitch => pitch.Id).ToList();
        var bookings = await db.PitchBookings.AsNoTracking()
            .Where(row => ids.Contains(row.PitchId) && row.StartsAt >= start && row.StartsAt < end && PitchBookingStatus.Sold.Contains(row.Status))
            .Select(row => new { row.StartsAt, row.TotalMinor, row.Paid })
            .ToListAsync(cancellationToken);
        var blocks = await db.PitchBlocks.AsNoTracking()
            .Where(row => ids.Contains(row.PitchId) && row.StartsAt < end && row.EndsAt > start)
            .Select(row => new { row.StartsAt, row.EndsAt })
            .ToListAsync(cancellationToken);
        var perDay = bookings.ToLookup(row => ZonedTime.LocalDate(row.StartsAt, zone));

        return new PanelMonth(timeZone, [.. Enumerable.Range(0, DateTime.DaysInMonth(first.Year, first.Month)).Select(first.AddDays).Select(day =>
        {
            var (dayStart, dayEnd) = (ZonedTime.StartOfDay(day, zone), ZonedTime.StartOfDay(day.AddDays(1), zone));
            return new MonthDay(
                day,
                perDay[day].Count(),
                perDay[day].Where(row => row.Paid).Sum(row => row.TotalMinor),
                blocks.Count(block => block.StartsAt < dayEnd && block.EndsAt > dayStart));
        })]);
    }

    /// <summary>By reference, name or phone, newest time first. The search text comes in the body, never in the address.</summary>
    public async Task<Result<Paged<PanelBookingEvent>>> SearchAsync(PanelBookingSearch search, CancellationToken cancellationToken)
    {
        var checks = new InputChecks()
            .That(search.Status is null || search.Status.All(PitchBookingStatus.All.Contains), "status", FieldErrors.Invalid)
            .That(search.From is not { } a || PitchesCatalogueService.IsReasonable(a), "from", FieldErrors.OutOfRange)
            .That(search.To is not { } b || PitchesCatalogueService.IsReasonable(b), "to", FieldErrors.OutOfRange);
        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        var zone = ZonedTime.Zone(ZoneOf(await PitchesAsync(null, search.PitchId, cancellationToken)));
        var now = time.Now();
        var bookings = db.PitchBookings.AsNoTracking();
        if (search.Status is { Count: > 0 } statuses)
        {
            bookings = bookings.WithStatus(statuses, now);
        }

        if (search.PitchId is { } pitchId)
        {
            bookings = bookings.Where(row => row.PitchId == pitchId);
        }

        if (search.From is { } from)
        {
            var start = ZonedTime.StartOfDay(from, zone);
            bookings = bookings.Where(row => row.StartsAt >= start);
        }

        if (search.To is { } to)
        {
            var end = ZonedTime.StartOfDay(to.AddDays(1), zone);
            bookings = bookings.Where(row => row.StartsAt < end);
        }

        if (!string.IsNullOrWhiteSpace(search.Q))
        {
            bookings = bookings.Where(Matches(search.Q));
        }

        var page = await bookings
            .OrderByDescending(row => row.StartsAt).ThenByDescending(row => row.Id)
            .ToPagedAsync(new PageRequest(search.Page, search.PageSize), cancellationToken);
        return page.Map(booking => booking.ToEvent(now));
    }

    /// <summary>
    /// The last days up to and including today, by the day that is played on. Occupancy is booked time over the time
    /// the pitches were open and not blocked.
    /// </summary>
    public async Task<Result<PitchesOverview>> OverviewAsync(int days, CancellationToken cancellationToken)
    {
        if (days is not (7 or 30 or 90))
        {
            return InputChecks.Fail("days", FieldErrors.OutOfRange);
        }

        var pitches = await PitchesAsync(null, null, cancellationToken);
        var zone = ZonedTime.Zone(ZoneOf(pitches));
        var to = ZonedTime.LocalDate(time.Now(), zone);
        var from = to.AddDays(1 - days);
        var (start, end) = (ZonedTime.StartOfDay(from, zone), ZonedTime.StartOfDay(to.AddDays(1), zone));
        var bookings = await db.PitchBookings.AsNoTracking().Include(row => row.Lines)
            .Where(row => row.StartsAt >= start && row.StartsAt < end
                && (PitchBookingStatus.Sold.Contains(row.Status)
                    // Giving up a hold is not a cancelled booking.
                    || (row.Status == PitchBookingStatus.Cancelled && row.ConfirmedAt != null)))
            .ToListAsync(cancellationToken);
        var blocks = (await db.PitchBlocks.AsNoTracking()
            .Where(row => row.StartsAt < end && row.EndsAt > start).ToListAsync(cancellationToken)).ToLookup(row => row.PitchId);

        var sold = bookings.Where(row => row.Status != PitchBookingStatus.Cancelled).ToList();
        var perDay = sold.ToLookup(row => ZonedTime.LocalDate(row.StartsAt, zone));
        var perPitch = sold.ToLookup(row => row.PitchId);
        var perHour = sold.SelectMany(row => row.Lines).ToLookup(line => ZonedTime.ToLocal(line.StartsAt, zone).Time.Hour);
        var dates = Enumerable.Range(0, days).Select(from.AddDays).ToList();
        var usage = pitches.Select(pitch =>
        {
            var terms = pitch.TermsUnder(options.Value);
            var slots = dates.SelectMany(date => PitchRules.SlotsOn(date, terms)).ToList();
            var open = slots.Sum(slot => (slot.Time.EndsAt - slot.Time.StartsAt).TotalMinutes
                - blocks[pitch.Id].Sum(block => PitchRules.OverlapMinutes(slot.Time.StartsAt, slot.Time.EndsAt, block.StartsAt, block.EndsAt)));
            var booked = perPitch[pitch.Id].Sum(row => (row.EndsAt - row.StartsAt).TotalMinutes);
            return (Pitch: pitch, Open: pitch.Active || booked > 0 ? open : 0, Booked: booked);
        }).ToList();

        return new PitchesOverview(
            from,
            to,
            Money.Currency,
            new OverviewTotals(
                sold.Count,
                Revenue(sold),
                bookings.Count - sold.Count,
                sold.Count(row => row.Status == PitchBookingStatus.NoShow),
                PitchRules.OccupancyPercent(usage.Sum(row => row.Booked), usage.Sum(row => row.Open))),
            [.. dates.Select(date => new OverviewDay(date, perDay[date].Count(), Revenue(perDay[date])))],
            [.. usage.Select(row => new OverviewPitch(
                row.Pitch.Id, row.Pitch.Name, perPitch[row.Pitch.Id].Count(), Revenue(perPitch[row.Pitch.Id]),
                PitchRules.OccupancyPercent(row.Booked, row.Open)))],
            [.. Enumerable.Range(0, 24).Select(hour => new OverviewHour(hour, perHour[hour].Count()))]);
    }

    /// <summary>Money that was actually taken and kept.</summary>
    private static long Revenue(IEnumerable<PitchBooking> bookings) => bookings.Sum(booking => booking.PaidMinor);

    private static Expression<Func<PitchBooking, bool>> Matches(string search)
    {
        var name = SearchText.Fold(search);
        var code = new string([.. search.Where(char.IsAsciiLetterOrDigit).Select(char.ToUpperInvariant)]);
        var phone = Phones.Normalize(search);
        var lastFour = LastFour(name);
        var hasCode = code.Length >= 3;
        return booking =>
            (hasCode && booking.Code.Replace("-", "").Contains(code))
            || (phone != null && booking.ContactPhone == phone)
            || (lastFour != null && booking.ContactPhone != null && booking.ContactPhone.EndsWith(lastFour))
            || (booking.ContactName != null && booking.ContactName.ToLower()
                .Replace("أ", "ا").Replace("إ", "ا").Replace("آ", "ا").Replace("ة", "ه").Replace("ى", "ي")
                .Replace("ؤ", "و").Replace("ئ", "ي").Contains(name));
    }

    /// <summary>
    /// The four digits that lists show of every phone number, when that is all that was typed. A search by any other
    /// part of a number would answer guesses, and so give away digit by digit what only an audited call may reveal.
    /// </summary>
    private static string? LastFour(string folded)
    {
        var typed = folded.Replace(" ", "");
        return typed.Length == 4 && typed.All(char.IsAsciiDigit) ? typed : null;
    }

    /// <summary>The calendar is drawn in one time zone: the one of the first facility shown.</summary>
    private static string ZoneOf(IReadOnlyList<Pitch> pitches) => pitches.Count == 0 ? FallbackZone : pitches[0].Facility!.TimeZone;

    private async Task<IReadOnlyList<Pitch>> PitchesAsync(Guid? facilityId, Guid? pitchId, CancellationToken cancellationToken) =>
        await PitchesCatalogueService.WithPlace(db.Pitches.AsNoTracking())
            .Where(pitch => (facilityId == null || pitch.FacilityId == facilityId) && (pitchId == null || pitch.Id == pitchId))
            .OrderBy(pitch => pitch.Facility!.SortOrder).ThenBy(pitch => pitch.SortOrder).ThenBy(pitch => pitch.Slug)
            .ToListAsync(cancellationToken);
}
