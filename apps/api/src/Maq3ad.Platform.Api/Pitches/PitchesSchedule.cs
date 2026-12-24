using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Schedule;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>Pitch bookings in "my schedule", the calendar and the countdown.</summary>
internal sealed class PitchesSchedule(PlatformDbContext db, TimeProvider time) : IScheduleSource
{
    public string Kind => ScheduleKinds.Pitch;

    public async Task<IReadOnlyList<ScheduleItem>> ListAsync(Guid userId, ScheduleFilter filter, CancellationToken cancellationToken)
    {
        var now = time.Now();
        var bookings = db.PitchBookings.AsNoTracking().WithPlace().Where(row => row.CustomerId == userId);
        if (filter.Statuses is { } statuses)
        {
            bookings = bookings.WithStatus(statuses, now);
        }

        if (filter.EndsAfter is { } after)
        {
            bookings = bookings.Where(row => row.EndsAt > after);
        }

        if (filter.StartsBefore is { } before)
        {
            bookings = bookings.Where(row => row.StartsAt < before);
        }

        return [.. (await bookings.ToListAsync(cancellationToken)).Select(booking => ToItem(booking, now))];
    }

    public async Task<ScheduleItem?> FindAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        var booking = await db.PitchBookings.AsNoTracking().WithPlace()
            .SingleOrDefaultAsync(row => row.Id == id && row.CustomerId == userId, cancellationToken);
        return booking is null ? null : ToItem(booking, time.Now());
    }

    private static ScheduleItem ToItem(PitchBooking booking, DateTimeOffset now)
    {
        var status = booking.StatusAt(now);
        var pitch = booking.Pitch!;
        var facility = pitch.Facility!;
        var sport = SportNames.Of(pitch.Sport);
        return new ScheduleItem(
            ScheduleKinds.Pitch,
            booking.Id,
            booking.Code,
            status,
            pitch.Name,
            new Localized($"{sport.Ar} · {facility.Name.Ar}", $"{sport.En} · {facility.Name.En}"),
            new SchedulePlace(facility.Name, facility.Address),
            booking.StartsAt,
            booking.EndsAt,
            facility.TimeZone,
            booking.Slots,
            booking.TotalMinor,
            Money.Currency,
            PitchBookingStatus.IsUnpaid(status) ? booking.DeadlineAt : null,
            booking.ConfirmedAt,
            // A move is news for as long as the customer can answer it; a cancellation by staff stays news.
            booking.NoticeKind == ChangeNoticeKinds.CancelledByStaff || booking.AwaitsAnswerAt(now) ? booking.NoticeKind : null,
            $"/bookings/pitches/{booking.Id}");
    }
}
