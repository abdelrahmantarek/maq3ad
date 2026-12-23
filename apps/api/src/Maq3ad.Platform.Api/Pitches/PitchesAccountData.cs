using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Schedule;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>What the pitches know about a customer: export, erasure and moving a guest's bookings to a member.</summary>
internal sealed class PitchesAccountData(
    PlatformDbContext db, TimeProvider time, PitchTimetable timetable, PitchSettlement settlement) : IAccountDataSource
{
    public string Section => "pitchBookings";

    public IReadOnlyCollection<Type> Covers { get; } = [typeof(PitchBooking), typeof(PitchBookingHistory)];

    public async Task<object?> ExportAsync(Guid userId, CancellationToken cancellationToken)
    {
        var now = time.Now();
        var bookings = await db.PitchBookings.AsNoTracking().WithPlace()
            .Include(row => row.Lines.OrderBy(line => line.Position))
            .Where(row => row.CustomerId == userId)
            .OrderBy(row => row.CreatedAt).ThenBy(row => row.Id)
            .ToListAsync(cancellationToken);
        if (bookings.Count == 0)
        {
            return null;
        }

        var ids = bookings.Select(row => row.Id).ToList();
        var history = (await db.PitchBookingHistory.AsNoTracking()
            .Where(row => ids.Contains(row.BookingId)).OrderBy(row => row.Id).ToListAsync(cancellationToken)).ToLookup(row => row.BookingId);
        return bookings.Select(booking => new
        {
            booking.Id,
            booking.Code,
            Status = booking.StatusAt(now),
            Pitch = booking.Pitch!.Name,
            Facility = booking.Pitch.Facility!.Name,
            booking.Pitch.Facility.TimeZone,
            booking.StartsAt,
            booking.EndsAt,
            Lines = booking.Lines.Select(line => new { line.StartsAt, line.Peak, line.PriceMinor, line.FeeMinor, line.TotalMinor }),
            Pricing = Pricing.Of(booking.SubtotalMinor, booking.FeesMinor),
            Contact = booking.ContactName is null ? null : new Contact(booking.ContactName, booking.ContactPhone ?? ""),
            booking.Players,
            booking.Note,
            booking.Paid,
            booking.RefundedMinor,
            ChangeNotice = booking.Notice(now),
            booking.TermsVersion,
            booking.CreatedAt,
            booking.ConfirmedAt,
            booking.CancelledAt,
            History = history[booking.Id].Select(row => new { row.At, row.From, row.To, row.Actor, row.Reason }),
        }).ToList();
    }

    public async Task<IReadOnlyList<ErasurePreviewItem>> PreviewErasureAsync(Guid userId, CancellationToken cancellationToken)
    {
        var now = time.Now();
        var bookings = await Upcoming(userId, now).AsNoTracking().Include(row => row.Pitch)
            .OrderBy(row => row.StartsAt).ToListAsync(cancellationToken);
        return [.. bookings.Select(booking => new ErasurePreviewItem(
            ScheduleKinds.Pitch, booking.Id, booking.Code, booking.Pitch!.Name, booking.StartsAt, RefundNow(booking, now)))];
    }

    public async Task EraseAsync(Erasure erasure, CancellationToken cancellationToken)
    {
        var upcoming = await Upcoming(erasure.UserId, erasure.At).Select(row => row.Id).ToListAsync(cancellationToken);
        foreach (var id in upcoming.Order())
        {
            if (await timetable.LockBookingAsync(id, cancellationToken) is not { } booking
                || !PitchRules.CanTransition(booking.StatusAt(erasure.At), PitchBookingStatus.Cancelled))
            {
                continue;
            }

            if (booking.Paid && RefundNow(booking, erasure.At) == 0)
            {
                // Too late for a refund, as the preview said: the time is given back, the payment stands.
                await timetable.StepAsync(booking, PitchBookingStatus.Cancelled, BookingActor.Customer, null, cancellationToken);
            }
            else
            {
                await settlement.EndAsync(booking, PitchBookingStatus.Cancelled, BookingActor.Customer, null, cancellationToken);
            }

            booking.NoticeNeedsAnswer = false;
            await db.SaveChangesAsync(cancellationToken);
        }

        await ForgetAsync(db.PitchBookings.Where(row => row.CustomerId == erasure.UserId), cancellationToken);
    }

    public Task MergeAsync(Guid guestId, Guid memberId, CancellationToken cancellationToken) =>
        db.PitchBookings.Where(row => row.CustomerId == guestId).ExecuteUpdateAsync(
            set => set.SetProperty(row => row.CustomerId, memberId).SetProperty(row => row.Version, row => row.Version + 1), cancellationToken);

    public Task<int> EraseStaleAsync(StaleCutoffs cutoffs, CancellationToken cancellationToken)
    {
        var (unpaid, ended) = (cutoffs.UnpaidBefore, cutoffs.EndedBefore);
        return ForgetAsync(
            db.PitchBookings.Where(row =>
                (row.Status == PitchBookingStatus.Expired && (row.PaymentDueAt ?? row.HoldExpiresAt) < unpaid)
                || (row.Status == PitchBookingStatus.Cancelled && row.CancelledAt < (row.ConfirmedAt == null ? unpaid : ended))
                || (PitchBookingStatus.Sold.Contains(row.Status) && row.EndsAt < ended)),
            cancellationToken);
    }

    /// <summary>Removes the person from bookings that still have one; returns how many there were.</summary>
    private async Task<int> ForgetAsync(IQueryable<PitchBooking> bookings, CancellationToken cancellationToken)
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

    private IQueryable<PitchBooking> Upcoming(Guid userId, DateTimeOffset now) =>
        db.PitchBookings.Where(row => row.CustomerId == userId && row.StartsAt > now).WithStatus(PitchBookingStatus.Live, now);

    private static long RefundNow(PitchBooking booking, DateTimeOffset now) =>
        PitchRules.CustomerCanCancel(booking.StatusAt(now), now, booking.CancelDeadlineAt, booking.NoticeNeedsAnswer) ? booking.PaidMinor : 0;
}

/// <summary>The customer's pitch bookings in the staff's customer file.</summary>
internal sealed class PitchesCustomerFile(PlatformDbContext db, TimeProvider time) : ICustomerFileSource
{
    public string Section => "pitchBookings";

    public async Task<IReadOnlyList<object>> ListAsync(Guid userId, CancellationToken cancellationToken)
    {
        var now = time.Now();
        var bookings = await db.PitchBookings.AsNoTracking().Where(row => row.CustomerId == userId)
            .OrderByDescending(row => row.CreatedAt).ThenByDescending(row => row.Id).ToListAsync(cancellationToken);
        return [.. bookings.Select(booking => booking.ToEvent(now))];
    }

    public async Task<IReadOnlyDictionary<Guid, CustomerActivity>> SummarizeAsync(
        IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken)
    {
        var rows = await db.PitchBookings.AsNoTracking()
            .Where(row => row.CustomerId != null && userIds.Contains(row.CustomerId.Value))
            .GroupBy(row => row.CustomerId!.Value)
            .Select(group => new
            {
                UserId = group.Key,
                Bookings = group.Count(row => row.ConfirmedAt != null || row.Status == PitchBookingStatus.PendingPayment),
                Created = group.Max(row => row.CreatedAt),
                Confirmed = group.Max(row => row.ConfirmedAt),
                Cancelled = group.Max(row => row.CancelledAt),
            })
            .ToListAsync(cancellationToken);
        return rows.ToDictionary(row => row.UserId, row => new CustomerActivity(
            row.Bookings, new[] { row.Created, row.Confirmed, row.Cancelled }.Max()));
    }
}
