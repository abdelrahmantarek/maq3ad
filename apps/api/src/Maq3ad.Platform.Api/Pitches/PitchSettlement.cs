using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Payments;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>What stands in the way: the codes of live bookings, and whether there is a block.</summary>
public sealed record Conflicts(IReadOnlyList<string> Bookings, bool Blocked)
{
    public bool Any => Blocked || Bookings.Count > 0;
}

/// <summary>Ends bookings together with their payment, and clears away the ones whose time has run out.</summary>
public sealed class PitchSettlement(PlatformDbContext db, TimeProvider time, PitchTimetable timetable, PaymentsService payments)
{
    /// <summary>
    /// Ends a locked booking. Its time is free again, a pending payment is cancelled and a paid one is refunded in
    /// full, fee included.
    /// </summary>
    public async Task EndAsync(PitchBooking booking, string to, BookingActor actor, string? reason, CancellationToken cancellationToken)
    {
        await timetable.StepAsync(booking, to, actor, reason, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        if (await payments.CloseAsync(PaymentSubjectKinds.Pitch, booking.Id, cancellationToken) is { } refunded)
        {
            booking.Paid = false;
            booking.RefundedMinor = refunded;
            await db.SaveChangesAsync(cancellationToken);
        }
    }

    /// <summary>
    /// Writes down what time has decided about a booking: an unpaid one past its deadline expires, a confirmed one
    /// past its end is completed. True when there was something to write.
    /// </summary>
    public async Task<bool> SettleAsync(Guid bookingId, CancellationToken cancellationToken)
    {
        if (await timetable.LockBookingAsync(bookingId, cancellationToken) is not { } booking)
        {
            return false;
        }

        var due = booking.StatusAt(time.Now());
        if (due == booking.Status)
        {
            return false;
        }

        if (due == PitchBookingStatus.Expired)
        {
            await EndAsync(booking, due, BookingActor.System, null, cancellationToken);
        }
        else
        {
            await timetable.StepAsync(booking, due, BookingActor.System, null, cancellationToken);
            await db.SaveChangesAsync(cancellationToken);
        }

        return true;
    }

    /// <summary>
    /// What is in the way of an interval on a locked pitch, leaving out one booking (the one being moved). Holds
    /// whose time has run out are expired on the spot instead of being reported.
    /// </summary>
    public async Task<Conflicts> ClearAsync(
        Guid pitchId, DateTimeOffset startsAt, DateTimeOffset endsAt, Guid? exceptBookingId, CancellationToken cancellationToken)
    {
        var holders = from occupancy in db.PitchOccupancies.AsNoTracking()
                      where occupancy.PitchId == pitchId && occupancy.StartsAt < endsAt && occupancy.EndsAt > startsAt
                          && (exceptBookingId == null || occupancy.BookingId != exceptBookingId)
                      orderby occupancy.StartsAt
                      select occupancy;

        var now = time.Now();
        var overdue = await (
            from holder in holders
            join booking in db.PitchBookings.AsNoTracking() on holder.BookingId equals booking.Id
            where (booking.Status == PitchBookingStatus.Held && booking.HoldExpiresAt <= now)
                || (booking.Status == PitchBookingStatus.PendingPayment && booking.PaymentDueAt <= now)
            select booking.Id).ToListAsync(cancellationToken);
        foreach (var id in overdue.Order())
        {
            await SettleAsync(id, cancellationToken);
        }

        var left = await holders.Select(row => row.BookingId).ToListAsync(cancellationToken);
        var codes = await db.PitchBookings.AsNoTracking()
            .Where(booking => left.Contains(booking.Id))
            .OrderBy(booking => booking.StartsAt)
            .Select(booking => booking.Code)
            .ToListAsync(cancellationToken);
        return new Conflicts(codes, left.Contains(null));
    }

    /// <summary>Clears an interval and takes it for a booking, in one step.</summary>
    public async Task<Result> TakeAsync(
        Guid pitchId, DateTimeOffset startsAt, DateTimeOffset endsAt, Guid bookingId, CancellationToken cancellationToken)
    {
        var conflicts = await ClearAsync(pitchId, startsAt, endsAt, bookingId, cancellationToken);
        return conflicts.Any
            ? PitchesErrors.SlotUnavailable
            : await timetable.TakeAsync(pitchId, startsAt, endsAt, bookingId, null, cancellationToken);
    }
}
