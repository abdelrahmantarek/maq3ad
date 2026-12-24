using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Demo;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Payments;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>
/// A customer's own bookings, from the hold to the cancellation. Every query starts from the customer's rows, so
/// somebody else's booking does not exist here.
/// </summary>
public sealed class PitchBookingsService(
    PlatformDbContext db,
    TimeProvider time,
    IOptions<PitchesOptions> options,
    PitchTimetable timetable,
    PitchSettlement settlement,
    PaymentsService payments,
    IRequestLedger requests,
    IConsentLog consents,
    IDemoMode demo)
{
    private const string Created = "pitchBooking.create";

    private PitchesOptions Policy => options.Value;

    /// <summary>
    /// Reserves consecutive slots for a few minutes. An earlier hold of the same customer on the same pitch is
    /// given up for the new one; if the new one cannot be had, the earlier one stays.
    /// </summary>
    public async Task<Result<PitchBookingView>> HoldAsync(
        Guid customerId, CreatePitchBookingRequest request, CancellationToken cancellationToken)
    {
        var checks = new InputChecks()
            .That(request.PitchId is not null, "pitchId", FieldErrors.Required)
            .That(request.StartsAt is not null, "startsAt", FieldErrors.Required)
            .That(request.Slots is not null, "slots", FieldErrors.Required)
            .That(request.Slots is null or >= 1, "slots", FieldErrors.OutOfRange)
            .RequestId(request.RequestId);
        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        var (pitchId, startsAt, slots) = (request.PitchId!.Value, request.StartsAt!.Value, request.Slots!.Value);
        var id = Guid.CreateVersion7(time.Now());
        var held = await db.InTransactionAsync<Guid>(async token =>
        {
            await timetable.LockCustomerAsync(customerId, token);
            var claim = await requests.ClaimAsync(
                customerId, Created, request.RequestId, RequestIds.Fingerprint(pitchId, startsAt, slots), id, token);
            if (claim.Failed)
            {
                return claim.Error;
            }

            if (claim.Value.Replayed)
            {
                return claim.Value.SubjectId;
            }

            await timetable.LockPitchesAsync([pitchId], token);
            if (await timetable.FindPitchAsync(pitchId, token) is not { } pitch)
            {
                return CommonErrors.NotFound;
            }

            var wanted = PitchRequests.Check(pitch, startsAt, slots, Policy, time.Now());
            if (wanted.Failed)
            {
                return wanted.Error;
            }

            await GiveUpHoldsAsync(customerId, pitchId, token);
            var now = time.Now();
            var unfinished = await db.PitchBookings.CountAsync(
                row => row.CustomerId == customerId
                    && ((row.Status == PitchBookingStatus.Held && row.HoldExpiresAt > now)
                        || (row.Status == PitchBookingStatus.PendingPayment && row.PaymentDueAt > now)), token);
            if (unfinished >= Policy.MaxUnpaidBookings)
            {
                return PitchesErrors.TooManyHolds.With(("max", Policy.MaxUnpaidBookings));
            }

            var booking = PitchRequests.NewBooking(id, pitchId, wanted.Value, BookingSources.Online, PitchBookingStatus.Held, Policy, now);
            booking.CustomerId = customerId;
            booking.HoldExpiresAt = now.AddMinutes(Policy.HoldMinutes);
            db.PitchBookings.Add(booking);
            timetable.Record(booking, null, PitchBookingStatus.Held, BookingActor.Customer, null);
            var taken = await settlement.TakeAsync(pitchId, booking.StartsAt, booking.EndsAt, id, token);
            return taken.Failed ? taken.Error : id;
        }, cancellationToken);
        return held.Failed ? held.Error : await FindAsync(customerId, held.Value, cancellationToken);
    }

    /// <summary>Adds the details and the consent, and opens the payment with its own short deadline.</summary>
    public async Task<Result<PitchBookingView>> CheckoutAsync(
        Guid customerId, Guid bookingId, PitchCheckoutRequest request, string language, CancellationToken cancellationToken)
    {
        var checks = new InputChecks();
        var contact = PitchRequests.CheckContact(checks, request.Contact, "contact.");
        checks.That(request.Players is null or (>= 1 and <= PitchLimits.MaxPlayers), "players", FieldErrors.OutOfRange)
            .OptionalText(request.Note, "note", PitchLimits.NoteLength, lines: true)
            .RequestId(request.RequestId);
        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        return await ChangeAsync(customerId, bookingId, "pitchBooking.checkout", request.RequestId,
            RequestIds.Fingerprint(bookingId, contact, request.Players, request.Note), async (booking, now, token) =>
            {
                if (booking.StatusAt(now) != PitchBookingStatus.Held)
                {
                    return PitchesErrors.BookingNotPayable;
                }

                var accepted = await consents.AcceptAsync(
                    customerId, request.Acceptance, ConsentSources.Pitch, booking.Id, language, token);
                if (accepted.Failed)
                {
                    return accepted.Error;
                }

                var stored = demo.Contact(contact, language);
                booking.ContactName = stored.Name;
                booking.ContactPhone = stored.Phone;
                booking.Players = request.Players;
                booking.Note = demo.FreeText(request.Note);
                booking.TermsVersion = accepted.Value;
                booking.PaymentDueAt = now.AddMinutes(Policy.PaymentMinutes);
                await timetable.StepAsync(booking, PitchBookingStatus.PendingPayment, BookingActor.Customer, null, token);
                var payment = await payments.OpenAsync(
                    PaymentSubjectKinds.Pitch, booking.Id, customerId, booking.TotalMinor, booking.PaymentDueAt.Value, token);
                booking.PaymentId = payment.Id;
                return Result.Ok;
            }, cancellationToken);
    }

    public Task<Result<PitchBookingView>> CancelAsync(
        Guid customerId, Guid bookingId, CancelBookingRequest request, CancellationToken cancellationToken)
    {
        if (new InputChecks().OptionalText(request.Reason, "reason", PitchLimits.ReasonLength).Failed(out var invalid))
        {
            return Task.FromResult<Result<PitchBookingView>>(invalid);
        }

        return ChangeAsync(customerId, bookingId, "pitchBooking.cancel", request.RequestId, RequestIds.Fingerprint(bookingId), async (booking, now, token) =>
        {
            var status = booking.StatusAt(now);
            if (!PitchRules.CanTransition(status, PitchBookingStatus.Cancelled))
            {
                return PitchesErrors.BookingNotCancellable;
            }

            if (!PitchRules.CustomerCanCancel(status, now, booking.CancelDeadlineAt, booking.AwaitsAnswerAt(now)))
            {
                return PitchesErrors.CancelWindowClosed.With(("cancelDeadlineAt", booking.CancelDeadlineAt));
            }

            // Cancelling is an answer, too.
            booking.NoticeNeedsAnswer = false;
            await settlement.EndAsync(booking, PitchBookingStatus.Cancelled, BookingActor.Customer, demo.FreeText(request.Reason), token);
            return Result.Ok;
        }, cancellationToken);
    }

    /// <summary>The customer agrees with a change staff made; from then on the usual cancellation window applies.</summary>
    public Task<Result<PitchBookingView>> AcceptChangeAsync(
        Guid customerId, Guid bookingId, AcceptChangeRequest request, CancellationToken cancellationToken) =>
        ChangeAsync(customerId, bookingId, "pitchBooking.acceptChange", request.RequestId, RequestIds.Fingerprint(bookingId), (booking, now, _) =>
        {
            if (!booking.AwaitsAnswerAt(now))
            {
                return Task.FromResult<Result>(PitchesErrors.NoPendingChange);
            }

            booking.NoticeNeedsAnswer = false;
            timetable.Record(booking, null, booking.Status, BookingActor.Customer, null);
            return Task.FromResult(Result.Ok);
        }, cancellationToken);

    /// <summary>
    /// Another time on the same pitch, of the same length and for the same total. The new time is taken and the old
    /// one given up in one step, so a refusal leaves the booking where it was.
    /// </summary>
    public Task<Result<PitchBookingView>> RescheduleAsync(
        Guid customerId, Guid bookingId, RescheduleRequest request, CancellationToken cancellationToken)
    {
        var checks = new InputChecks()
            .That(request.StartsAt is not null, "startsAt", FieldErrors.Required)
            .That(request.Version is not null, "version", FieldErrors.Required);
        if (checks.Failed(out var invalid))
        {
            return Task.FromResult<Result<PitchBookingView>>(invalid);
        }

        var startsAt = request.StartsAt!.Value;
        return ChangeAsync(customerId, bookingId, "pitchBooking.reschedule", request.RequestId, RequestIds.Fingerprint(bookingId, startsAt), async (booking, now, token) =>
        {
            if (booking.Version != request.Version)
            {
                return CommonErrors.VersionConflict;
            }

            var status = booking.StatusAt(now);
            if (status != PitchBookingStatus.Confirmed)
            {
                return PitchesErrors.BookingNotCancellable;
            }

            if (!PitchRules.CustomerCanReschedule(status, now, booking.StartsAt, booking.CancelDeadlineAt, booking.AwaitsAnswerAt(now)))
            {
                return PitchesErrors.CancelWindowClosed.With(("cancelDeadlineAt", booking.CancelDeadlineAt));
            }

            var pitch = (await timetable.FindPitchAsync(booking.PitchId, token))!;
            var wanted = PitchRequests.Check(pitch, startsAt, booking.Slots, Policy, now);
            if (wanted.Failed)
            {
                return wanted.Error;
            }

            if (wanted.Value.Sum(slot => slot.Price.TotalMinor) != booking.TotalMinor)
            {
                return PitchesErrors.PriceDiffers;
            }

            PitchRequests.Reprice(booking, wanted.Value);
            // The customer chose this time, so what staff had changed before no longer matters.
            booking.ClearNotice();
            timetable.Record(booking, status, status, BookingActor.Customer, null);
            return await settlement.TakeAsync(booking.PitchId, booking.StartsAt, booking.EndsAt, booking.Id, token);
        }, cancellationToken, lockPitch: true);
    }

    public async Task<Result<PitchBookingView>> FindAsync(Guid customerId, Guid bookingId, CancellationToken cancellationToken)
    {
        var booking = await Of(customerId).SingleOrDefaultAsync(row => row.Id == bookingId, cancellationToken);
        return booking is null ? CommonErrors.NotFound : (await ViewAsync([booking], cancellationToken))[0];
    }

    /// <summary>The reference of a booking that is made; one that is not has nothing to show at the pitch.</summary>
    public Task<string?> ReferenceAsync(Guid customerId, Guid bookingId, CancellationToken cancellationToken) =>
        db.PitchBookings
            .Where(row => row.Id == bookingId && row.CustomerId == customerId && row.ConfirmedAt != null)
            .Select(row => row.Code)
            .SingleOrDefaultAsync(cancellationToken);

    /// <summary>Newest first.</summary>
    public async Task<Paged<PitchBookingView>> ListAsync(Guid customerId, PageRequest page, CancellationToken cancellationToken)
    {
        var bookings = await Of(customerId)
            .OrderByDescending(booking => booking.CreatedAt).ThenByDescending(booking => booking.Id)
            .ToPagedAsync(page, cancellationToken);
        return new Paged<PitchBookingView>(
            await ViewAsync(bookings.Items, cancellationToken), bookings.Total, bookings.Page, bookings.PageSize);
    }

    /// <summary>
    /// The frame of every change to an existing booking: one transaction, the request claimed once, the booking
    /// locked and read fresh, and the result returned as it is afterwards.
    /// </summary>
    private async Task<Result<PitchBookingView>> ChangeAsync(
        Guid customerId,
        Guid bookingId,
        string scope,
        string? requestId,
        string fingerprint,
        Func<PitchBooking, DateTimeOffset, CancellationToken, Task<Result>> change,
        CancellationToken cancellationToken,
        bool lockPitch = false)
    {
        var changed = await db.InTransactionAsync(async token =>
        {
            var pitchId = await db.PitchBookings.Where(row => row.Id == bookingId && row.CustomerId == customerId)
                .Select(row => (Guid?)row.PitchId).SingleOrDefaultAsync(token);
            if (pitchId is null)
            {
                return CommonErrors.NotFound;
            }

            var claim = await requests.ClaimAsync(customerId, scope, requestId, fingerprint, bookingId, token);
            if (claim.Failed)
            {
                return claim.Error;
            }

            if (claim.Value.Replayed)
            {
                return Result.Ok;
            }

            if (lockPitch)
            {
                await timetable.LockPitchesAsync([pitchId.Value], token);
            }

            var booking = (await timetable.LockBookingAsync(bookingId, token))!;
            if (booking.PitchId != pitchId)
            {
                // Staff moved it to another pitch while this call was waiting.
                return CommonErrors.VersionConflict;
            }

            var result = await change(booking, time.Now(), token);
            if (!result.Failed)
            {
                await db.SaveChangesAsync(token);
            }

            return result;
        }, cancellationToken);
        return changed.Failed ? changed.Error : await FindAsync(customerId, bookingId, cancellationToken);
    }

    private async Task GiveUpHoldsAsync(Guid customerId, Guid pitchId, CancellationToken cancellationToken)
    {
        var held = await db.PitchBookings
            .Where(row => row.CustomerId == customerId && row.PitchId == pitchId && row.Status == PitchBookingStatus.Held)
            .Select(row => row.Id)
            .ToListAsync(cancellationToken);
        foreach (var id in held.Order())
        {
            // One that ran out by itself is recorded as expired, not as given up.
            if (!await settlement.SettleAsync(id, cancellationToken)
                && await timetable.LockBookingAsync(id, cancellationToken) is { Status: PitchBookingStatus.Held } booking)
            {
                await settlement.EndAsync(booking, PitchBookingStatus.Cancelled, BookingActor.Customer, null, cancellationToken);
            }
        }
    }

    private IQueryable<PitchBooking> Of(Guid customerId) => db.PitchBookings.AsNoTracking()
        .Include(booking => booking.Lines.OrderBy(line => line.Position))
        .Include(booking => booking.Pitch).ThenInclude(pitch => pitch!.Facility).ThenInclude(facility => facility!.Area)
        .Where(booking => booking.CustomerId == customerId);

    private async Task<IReadOnlyList<PitchBookingView>> ViewAsync(IReadOnlyList<PitchBooking> bookings, CancellationToken cancellationToken)
    {
        var paid = await payments.FindAsync(PaymentSubjectKinds.Pitch, [.. bookings.Select(booking => booking.Id)], cancellationToken);
        var now = time.Now();
        return [.. bookings.Select(booking => booking.ToView(paid.GetValueOrDefault(booking.Id), Policy, now))];
    }
}
