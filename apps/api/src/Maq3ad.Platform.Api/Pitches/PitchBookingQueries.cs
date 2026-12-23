using Maq3ad.Platform.Api.Data;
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

    /// <summary>
    /// Empties the personal columns of these bookings and of their history. The bookings stay as they are. Returns
    /// how many of them still had something to forget.
    /// </summary>
    public static async Task<int> ForgetPersonAsync(
        this PlatformDbContext db, IQueryable<PitchBooking> bookings, CancellationToken cancellationToken)
    {
        var ids = await bookings
            .Where(row => row.ContactName != null || row.ContactPhone != null || row.Note != null || row.NoticeReason != null
                || db.PitchBookingHistory.Any(step => step.BookingId == row.Id && step.Reason != null))
            .Select(row => row.Id).ToListAsync(cancellationToken);
        await db.PitchBookingHistory.Where(row => ids.Contains(row.BookingId) && row.Reason != null)
            .ExecuteUpdateAsync(set => set.SetProperty(row => row.Reason, (string?)null), cancellationToken);
        return await db.PitchBookings.Where(row => ids.Contains(row.Id)).ExecuteUpdateAsync(set => set
            .SetProperty(row => row.ContactName, (string?)null)
            .SetProperty(row => row.ContactPhone, (string?)null)
            .SetProperty(row => row.Note, (string?)null)
            .SetProperty(row => row.NoticeReason, (string?)null)
            .SetProperty(row => row.Version, row => row.Version + 1), cancellationToken);
    }
}
