using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Pitches;

internal static class PitchBookingQueries
{
    /// <summary>
    /// Filters by <see cref="PitchBooking.StatusAt"/>, in SQL: a hold that ran out a moment ago counts as expired and
    /// a booking that just ended as completed, whether or not the worker has written it down yet.
    /// </summary>
    public static IQueryable<PitchBooking> WithStatus(
        this IQueryable<PitchBooking> bookings, IReadOnlyCollection<string> statuses, DateTimeOffset now)
    {
        var held = statuses.Contains(PitchBookingStatus.Held);
        var pending = statuses.Contains(PitchBookingStatus.PendingPayment);
        var confirmed = statuses.Contains(PitchBookingStatus.Confirmed);
        var expired = statuses.Contains(PitchBookingStatus.Expired);
        var completed = statuses.Contains(PitchBookingStatus.Completed);
        var settled = statuses.Except(PitchBookingStatus.Live).ToArray();
        return bookings.Where(row =>
            (row.Status == PitchBookingStatus.Held && ((held && row.HoldExpiresAt > now) || (expired && row.HoldExpiresAt <= now)))
            || (row.Status == PitchBookingStatus.PendingPayment && ((pending && row.PaymentDueAt > now) || (expired && row.PaymentDueAt <= now)))
            || (row.Status == PitchBookingStatus.Confirmed && ((confirmed && row.EndsAt > now) || (completed && row.EndsAt <= now)))
            || settled.Contains(row.Status));
    }

    public static IQueryable<PitchBooking> WithPlace(this IQueryable<PitchBooking> bookings) =>
        bookings.Include(booking => booking.Pitch).ThenInclude(pitch => pitch!.Facility).ThenInclude(facility => facility!.Area);
}
