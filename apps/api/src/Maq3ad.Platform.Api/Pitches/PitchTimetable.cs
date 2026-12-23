using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>Who changes a booking, for its history.</summary>
public sealed record BookingActor(string Kind, string? Name = null)
{
    public static readonly BookingActor Customer = new(Actors.Customer);

    public static readonly BookingActor System = new(Actors.System);

    public static BookingActor Staff(string name) => new(Actors.Staff, name);
}

/// <summary>
/// The only code that takes, moves and frees time on a pitch and that changes the status of a booking. Everything
/// here runs inside the caller's transaction and leaves payments alone: see <see cref="PitchSettlement"/>. Locks are
/// always taken in the order customer, pitches (by id), booking, so two writers wait for each other instead of
/// deadlocking; the exclusion constraint on <see cref="PitchOccupancy"/> still has the last word.
/// </summary>
public sealed class PitchTimetable(PlatformDbContext db, TimeProvider time)
{
    /// <summary>One customer starts one booking at a time, so that the limit on unpaid bookings holds.</summary>
    public Task LockCustomerAsync(Guid customerId, CancellationToken cancellationToken) =>
        db.Database.ExecuteSqlAsync(
            $"SELECT pg_advisory_xact_lock(hashtextextended({"pitch-customer:" + customerId}, 0))", cancellationToken);

    /// <summary>Writers of one pitch take turns. Readers and bookings that only refer to it are not held up.</summary>
    public Task LockPitchesAsync(IEnumerable<Guid> pitchIds, CancellationToken cancellationToken)
    {
        var ids = pitchIds.Distinct().ToArray();
        return db.Database.ExecuteSqlAsync(
            $"""SELECT 1 FROM platform."Pitches" WHERE "Id" = ANY({ids}) ORDER BY "Id" FOR NO KEY UPDATE""", cancellationToken);
    }

    /// <summary>Waits for other writers of the booking, then reads it as they left it.</summary>
    public async Task<PitchBooking?> LockBookingAsync(Guid bookingId, CancellationToken cancellationToken)
    {
        await db.Database.ExecuteSqlAsync(
            $"""SELECT 1 FROM platform."PitchBookings" WHERE "Id" = {bookingId} FOR UPDATE""", cancellationToken);
        return await db.PitchBookings
            .Include(booking => booking.Lines.OrderBy(line => line.Position))
            .SingleOrDefaultAsync(booking => booking.Id == bookingId, cancellationToken);
    }

    /// <summary>The pitch with its facility and area, tracked.</summary>
    public Task<Pitch?> FindPitchAsync(Guid pitchId, CancellationToken cancellationToken) =>
        PitchesCatalogueService.WithPlace(db.Pitches).SingleOrDefaultAsync(pitch => pitch.Id == pitchId, cancellationToken);

    /// <summary>
    /// Writes an interval down as taken by a booking (moving it if it already has one) or by a block, and saves
    /// everything pending. The database refuses an overlap even if two writers got here at once.
    /// </summary>
    public async Task<Result> TakeAsync(
        Guid pitchId, DateTimeOffset startsAt, DateTimeOffset endsAt, Guid? bookingId, Guid? blockId, CancellationToken cancellationToken)
    {
        var occupancy = bookingId is null
            ? null
            : await db.PitchOccupancies.SingleOrDefaultAsync(row => row.BookingId == bookingId, cancellationToken);
        if (occupancy is null)
        {
            db.PitchOccupancies.Add(new PitchOccupancy
            {
                Id = Guid.CreateVersion7(time.Now()),
                PitchId = pitchId,
                StartsAt = startsAt,
                EndsAt = endsAt,
                BookingId = bookingId,
                BlockId = blockId,
            });
        }
        else
        {
            occupancy.PitchId = pitchId;
            occupancy.StartsAt = startsAt;
            occupancy.EndsAt = endsAt;
        }

        try
        {
            await db.SaveChangesAsync(cancellationToken);
            return Result.Ok;
        }
        catch (DbUpdateException exception) when (exception.IsExclusionViolation(PitchOccupancy.NoOverlap))
        {
            return PitchesErrors.SlotUnavailable;
        }
    }

    /// <summary>Moves a booking to another status, frees its time when it no longer needs it, and writes the history row.</summary>
    public async Task StepAsync(
        PitchBooking booking, string to, BookingActor actor, string? reason, CancellationToken cancellationToken)
    {
        if (!PitchRules.CanTransition(booking.Status, to))
        {
            throw new InvalidOperationException($"A booking cannot go from {booking.Status} to {to}.");
        }

        var now = time.Now();
        Record(booking, booking.Status, to, actor, reason);
        booking.Status = to;
        // Also when it stays the same: whoever read the booking before this step has to read it again.
        db.Entry(booking).Property(row => row.Status).IsModified = true;
        switch (to)
        {
            case PitchBookingStatus.Confirmed:
                booking.ConfirmedAt = now;
                break;
            case PitchBookingStatus.Cancelled:
                booking.CancelledAt = now;
                break;
        }

        if (to is PitchBookingStatus.Cancelled or PitchBookingStatus.Expired)
        {
            await db.PitchOccupancies.Where(row => row.BookingId == booking.Id).ExecuteDeleteAsync(cancellationToken);
        }
    }

    public void Record(PitchBooking booking, string? from, string to, BookingActor actor, string? reason) =>
        db.PitchBookingHistory.Add(new PitchBookingHistory
        {
            BookingId = booking.Id,
            At = time.Now(),
            From = from,
            To = to,
            Actor = actor.Kind,
            ActorName = actor.Name,
            Reason = reason,
        });
}
