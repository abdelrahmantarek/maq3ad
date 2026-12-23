using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Payments;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>Confirms a booking when its payment succeeds.</summary>
internal sealed class PitchPayments(PlatformDbContext db, TimeProvider time, PitchTimetable timetable) : IPaymentSubject
{
    public string Kind => PaymentSubjectKinds.Pitch;

    public async Task<Result<PaymentSubjectState>> ConfirmPaidAsync(Payment payment, CancellationToken cancellationToken)
    {
        if (await timetable.LockBookingAsync(payment.SubjectId, cancellationToken) is not { } booking)
        {
            return CommonErrors.NotFound;
        }

        // Read again under the lock: the deadline may have passed or the booking may have been cancelled meanwhile.
        var status = booking.StatusAt(time.Now());
        if (status != PitchBookingStatus.PendingPayment || booking.PaymentId != payment.Id)
        {
            return status == PitchBookingStatus.Expired ? PaymentErrors.Expired : PaymentErrors.NotPending;
        }

        booking.Paid = true;
        await timetable.StepAsync(booking, PitchBookingStatus.Confirmed, BookingActor.Customer, null, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        return new PaymentSubjectState(Kind, booking.Id, booking.Status);
    }

    public async Task<PaymentSubjectState> DescribeAsync(Guid subjectId, CancellationToken cancellationToken)
    {
        var booking = await db.PitchBookings.AsNoTracking().SingleAsync(row => row.Id == subjectId, cancellationToken);
        return new PaymentSubjectState(Kind, booking.Id, booking.StatusAt(time.Now()));
    }
}
