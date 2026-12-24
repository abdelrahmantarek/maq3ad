using Maq3ad.Platform.Api.Audit;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Demo;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Panel;
using Maq3ad.Platform.Api.Payments;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>
/// What staff do with bookings and blocks. The rules for time are the customers' rules; what staff may do beyond
/// them is to move and cancel at any time, and everything they do is audited.
/// </summary>
public sealed class PitchesPanelBookings(
    PlatformDbContext db,
    TimeProvider time,
    IOptions<PitchesOptions> options,
    ICurrentUser current,
    PitchTimetable timetable,
    PitchSettlement settlement,
    PaymentsService payments,
    IRequestLedger requests,
    IDemoMode demo,
    AccountLifecycle lifecycle,
    IAuditLog audit)
{
    private const string Subject = "pitchBooking";
    private const string BlockSubject = "pitchBlock";

    public async Task<Result<PanelBooking>> FindAsync(Guid bookingId, CancellationToken cancellationToken)
    {
        var booking = await db.PitchBookings.AsNoTracking()
            .Include(row => row.Pitch).ThenInclude(pitch => pitch!.Facility)
            .SingleOrDefaultAsync(row => row.Id == bookingId, cancellationToken);
        if (booking is null)
        {
            return CommonErrors.NotFound;
        }

        var history = await HistoryAsync(bookingId, cancellationToken);
        var payment = await payments.FindAsync(PaymentSubjectKinds.Pitch, bookingId, cancellationToken);
        return booking.ToPanelView(payment, history, await AuditedAsync(bookingId, cancellationToken), options.Value, time.Now());
    }

    /// <summary>A booking taken at the desk or on the phone. It is confirmed at once, paid or not.</summary>
    public async Task<Result<PanelBooking>> CreateAsync(
        PanelCreateBookingRequest request, string language, CancellationToken cancellationToken)
    {
        var checks = new InputChecks()
            .That(request.PitchId is not null, "pitchId", FieldErrors.Required)
            .That(request.StartsAt is not null, "startsAt", FieldErrors.Required)
            .That(request.Slots is not null, "slots", FieldErrors.Required)
            .That(request.Slots is null or >= 1, "slots", FieldErrors.OutOfRange);
        var contact = PitchRequests.CheckContact(checks, request.Customer, "customer.");
        checks.That(request.Paid is not null, "paid", FieldErrors.Required)
            .That(request.InformedOfPolicies == true, "informedOfPolicies", FieldErrors.MustAccept)
            .OptionalText(request.Note, "note", PitchLimits.NoteLength, lines: true)
            .RequestId(request.RequestId);
        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        var (pitchId, startsAt, slots) = (request.PitchId!.Value, request.StartsAt!.Value, request.Slots!.Value);
        var id = Guid.CreateVersion7(time.Now());
        var created = await db.InTransactionAsync<Guid>(async token =>
        {
            var claim = await requests.ClaimAsync(current.RequiredId, "panel.pitchBooking.create", request.RequestId,
                RequestIds.Fingerprint(pitchId, startsAt, slots, contact, request.Paid, request.Note), id, token);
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

            var now = time.Now();
            var wanted = PitchRequests.Check(pitch, startsAt, slots, options.Value, now);
            if (wanted.Failed)
            {
                return wanted.Error;
            }

            var booking = PitchRequests.NewBooking(
                id, pitchId, wanted.Value, BookingSources.Panel, PitchBookingStatus.Confirmed, options.Value, now);
            var stored = demo.Contact(contact, language);
            booking.ContactName = stored.Name;
            booking.ContactPhone = stored.Phone;
            // Staff wrote this one, so demo mode keeps it.
            booking.Note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim();
            booking.ConfirmedAt = now;
            db.PitchBookings.Add(booking);
            timetable.Record(booking, null, PitchBookingStatus.Confirmed, await StaffAsync(token), null);
            var taken = await settlement.TakeAsync(pitchId, booking.StartsAt, booking.EndsAt, id, token);
            if (taken.Failed)
            {
                return taken.Error;
            }

            if (request.Paid == true)
            {
                await RecordPaymentAsync(booking, token);
            }

            await audit.RecordAsync("pitchBooking.create", Subject, id, booking.Code, Span(booking, pitch), token);
            return id;
        }, cancellationToken);
        return created.Failed ? created.Error : await FindAsync(created.Value, cancellationToken);
    }

    /// <summary>
    /// Another time or another pitch. The customer keeps the price, is told why, and may accept the change or cancel
    /// for a full refund until the booking starts at its new time.
    /// </summary>
    public async Task<Result<PanelBooking>> MoveAsync(Guid bookingId, PanelMoveRequest request, CancellationToken cancellationToken)
    {
        var checks = new InputChecks()
            .That(request.StartsAt is not null, "startsAt", FieldErrors.Required)
            .Text(request.Reason, "reason", PitchLimits.ReasonLength, lines: true)
            .That(request.Version is not null, "version", FieldErrors.Required);
        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        var startsAt = request.StartsAt!.Value;
        var reason = request.Reason!.Trim();
        var fingerprint = RequestIds.Fingerprint(bookingId, request.PitchId, startsAt, reason);
        return await ChangeAsync(bookingId, "panel.pitchBooking.move", request.RequestId, fingerprint, request.Version, request.PitchId, async (booking, now, token) =>
        {
            if (booking.StatusAt(now) != PitchBookingStatus.Confirmed || booking.StartsAt <= now)
            {
                return PitchesErrors.BookingNotMovable;
            }

            var from = (await timetable.FindPitchAsync(booking.PitchId, token))!;
            if (await timetable.FindPitchAsync(request.PitchId ?? booking.PitchId, token) is not { } to)
            {
                return CommonErrors.NotFound;
            }

            var before = Span(booking, from);
            if (to.Id == booking.PitchId && startsAt == booking.StartsAt)
            {
                return InputChecks.Fail("startsAt", FieldErrors.Invalid);
            }

            var wanted = PitchRequests.Check(to, startsAt, booking.Slots, options.Value, now);
            if (wanted.Failed)
            {
                return wanted.Error;
            }

            // Moved again before the customer answered: what they agreed to is still the first time.
            var known = booking is { NoticeNeedsAnswer: true, NoticePreviousStartsAt: { } first } ? first : booking.StartsAt;
            booking.PitchId = to.Id;
            PitchRequests.Retime(booking, wanted.Value);
            Notify(booking, ChangeNoticeKinds.Moved, reason, known, needsAnswer: booking.CustomerId is not null, now);
            timetable.Record(booking, booking.Status, booking.Status, await StaffAsync(token), reason);
            var taken = await settlement.TakeAsync(to.Id, booking.StartsAt, booking.EndsAt, booking.Id, token);
            if (taken.Failed)
            {
                return taken.Error;
            }

            await audit.RecordAsync("pitchBooking.move", Subject, booking.Id, booking.Code, $"{before} -> {Span(booking, to)}", token);
            return Result.Ok;
        }, cancellationToken);
    }

    /// <summary>Staff may cancel until the booking is over; what was paid goes back in full.</summary>
    public async Task<Result<PanelBooking>> CancelAsync(Guid bookingId, PanelCancelRequest request, CancellationToken cancellationToken)
    {
        var checks = new InputChecks()
            .Text(request.Reason, "reason", PitchLimits.ReasonLength, lines: true)
            .That(request.Version is not null, "version", FieldErrors.Required);
        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        var reason = request.Reason!.Trim();
        return await ChangeAsync(bookingId, "panel.pitchBooking.cancel", request.RequestId, RequestIds.Fingerprint(bookingId, reason), request.Version, null, async (booking, now, token) =>
        {
            if (!PitchRules.CanTransition(booking.StatusAt(now), PitchBookingStatus.Cancelled))
            {
                return PitchesErrors.BookingNotCancellable;
            }

            Notify(booking, ChangeNoticeKinds.CancelledByStaff, reason, null, needsAnswer: false, now);
            await settlement.EndAsync(booking, PitchBookingStatus.Cancelled, await StaffAsync(token), reason, token);
            await audit.RecordAsync("pitchBooking.cancel", Subject, booking.Id, booking.Code,
                booking.RefundedMinor is { } refunded ? $"{Money.Text(refunded)} refunded" : "nothing to refund", token);
            return Result.Ok;
        }, cancellationToken);
    }

    /// <summary>Money taken at the desk for a booking that was made without payment.</summary>
    public Task<Result<PanelBooking>> MarkPaidAsync(Guid bookingId, VersionedRequest request, CancellationToken cancellationToken) =>
        ChangeAsync(bookingId, request.Version, async (booking, now, token) =>
        {
            if (booking.Paid || !PitchBookingStatus.Sold.Contains(booking.StatusAt(now)))
            {
                return PitchesErrors.AlreadyPaid;
            }

            await RecordPaymentAsync(booking, token);
            await audit.RecordAsync("pitchBooking.markPaid", Subject, booking.Id, booking.Code, Money.Text(booking.TotalMinor), token);
            return Result.Ok;
        }, cancellationToken);

    /// <summary>
    /// Whether they came: <c>completed</c> or <c>noShow</c>. Decided once and without any effect on the payment, also
    /// for a booking that the clock has completed in the meantime.
    /// </summary>
    public Task<Result<PanelBooking>> RecordAttendanceAsync(
        Guid bookingId, bool attended, VersionedRequest request, CancellationToken cancellationToken) =>
        ChangeAsync(bookingId, request.Version, async (booking, now, token) =>
        {
            if (booking.AttendanceOpenUntil(await HistoryAsync(bookingId, token), options.Value, now) is null)
            {
                return PitchesErrors.AttendanceNotOpen;
            }

            var status = attended ? PitchBookingStatus.Completed : PitchBookingStatus.NoShow;
            await timetable.StepAsync(booking, status, await StaffAsync(token), null, token);
            await audit.RecordAsync(attended ? "pitchBooking.complete" : "pitchBooking.noShow", Subject, booking.Id, booking.Code, null, token);
            return Result.Ok;
        }, cancellationToken);

    public async Task<Result<RevealedPhone>> RevealPhoneAsync(Guid bookingId, CancellationToken cancellationToken)
    {
        var booking = await db.PitchBookings.AsNoTracking()
            .Where(row => row.Id == bookingId)
            .Select(row => new { row.Code, row.ContactPhone })
            .SingleOrDefaultAsync(cancellationToken);
        if (booking?.ContactPhone is null)
        {
            return CommonErrors.NotFound;
        }

        await audit.RecordAsync("pitchBooking.revealPhone", Subject, bookingId, booking.Code, null, cancellationToken);
        return new RevealedPhone(booking.ContactPhone);
    }

    /// <summary>
    /// Corrects who the booking is for, when somebody asks at the desk who has no account or has lost the way into
    /// it. An account keeps its own details. The audit log says that it was done and by whom, not what was changed.
    /// </summary>
    public async Task<Result<PanelBooking>> CorrectContactAsync(
        Guid bookingId, PanelContactCorrection request, string language, CancellationToken cancellationToken)
    {
        var checks = new InputChecks();
        var contact = PitchRequests.CheckContact(checks, new Contact(request.Name!, request.Phone!), "");
        checks.That(request.Version is not null, "version", FieldErrors.Required);
        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        return await ChangeAsync(bookingId, request.Version, async (booking, _, token) =>
        {
            // Nobody is put back on a booking that was made to forget its person.
            if (booking.ContactName is null)
            {
                return PitchesErrors.ContactErased;
            }

            var stored = demo.Contact(contact, language);
            booking.ContactName = stored.Name;
            booking.ContactPhone = stored.Phone;
            // Also when nothing differs, so that of two corrections at once the second one is told to look again.
            db.Entry(booking).Property(row => row.ContactName).IsModified = true;
            lifecycle.Note(DataRequestKinds.Rectification, DataRequestChannels.Staff);
            await audit.RecordAsync("pitchBooking.correctContact", Subject, booking.Id, booking.Code, null, token);
            return Result.Ok;
        }, cancellationToken);
    }

    /// <summary>
    /// Forgets the person on a booking that staff entered: it has no account, so there is no customer file to erase.
    /// The booking keeps its time, status and amounts. Doing it again changes nothing.
    /// </summary>
    public async Task<Result<PanelBooking>> EraseContactAsync(
        Guid bookingId, CustomerEraseRequest request, CancellationToken cancellationToken)
    {
        var checks = new InputChecks()
            .That(request.Confirm == CustomerEraseRequest.Confirmation, "confirm", FieldErrors.Invalid)
            .Text(request.Reason, "reason", max: PitchLimits.ReasonLength, min: 3, lines: true);
        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        return await ChangeAsync(bookingId, null, null, "", null, null, async (booking, _, token) =>
        {
            if (booking.CustomerId is not null)
            {
                return PitchesErrors.BookingHasAccount;
            }

            var reason = ReasonText.WithoutPerson(request.Reason, booking.ContactName, booking.ContactPhone);
            if (await db.ForgetPersonAsync(db.PitchBookings.Where(row => row.Id == bookingId), token) > 0)
            {
                lifecycle.Note(DataRequestKinds.Erasure, DataRequestChannels.Staff);
                await audit.RecordAsync("pitchBooking.eraseContact", Subject, booking.Id, booking.Code, reason, token);
            }

            return Result.Ok;
        }, cancellationToken);
    }

    /// <summary>
    /// Takes time off sale. It never pushes anybody out: with live bookings in the way it is refused and says which
    /// ones, so that staff move or cancel them (with a reason and a refund) first.
    /// </summary>
    public async Task<Result<PanelBlock>> BlockAsync(PanelBlockRequest request, CancellationToken cancellationToken)
    {
        var now = time.Now();
        var checks = new InputChecks()
            .That(request.PitchId is not null, "pitchId", FieldErrors.Required)
            .That(request.StartsAt is not null, "startsAt", FieldErrors.Required)
            .That(request.EndsAt is not null, "endsAt", FieldErrors.Required)
            .That(request.EndsAt is not { } last || (last > now && last > request.StartsAt), "endsAt", FieldErrors.OutOfRange)
            .That(request.EndsAt - request.StartsAt is not { } length || length <= TimeSpan.FromDays(PitchLimits.MaxBlockDays), "endsAt", FieldErrors.OutOfRange)
            .Text(request.Reason, "reason", PitchLimits.ReasonLength, lines: true)
            .RequestId(request.RequestId);
        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        var (pitchId, startsAt, endsAt) = (request.PitchId!.Value, request.StartsAt!.Value, request.EndsAt!.Value);
        var reason = request.Reason!.Trim();
        var id = Guid.CreateVersion7(now);
        return await db.InTransactionAsync<PanelBlock>(async token =>
        {
            var claim = await requests.ClaimAsync(current.RequiredId, "panel.pitchBlock.create", request.RequestId,
                RequestIds.Fingerprint(pitchId, startsAt, endsAt, reason), id, token);
            if (claim.Failed)
            {
                return claim.Error;
            }

            if (claim.Value.Replayed)
            {
                var first = await db.PitchBlocks.AsNoTracking().SingleOrDefaultAsync(row => row.Id == claim.Value.SubjectId, token);
                return first is null ? CommonErrors.NotFound : first.ToView();
            }

            await timetable.LockPitchesAsync([pitchId], token);
            if (await timetable.FindPitchAsync(pitchId, token) is not { } pitch)
            {
                return CommonErrors.NotFound;
            }

            var conflicts = await settlement.ClearAsync(pitchId, startsAt, endsAt, null, token);
            if (conflicts.Any)
            {
                return PitchesErrors.SlotUnavailable.With(("bookings", conflicts.Bookings));
            }

            var block = new PitchBlock
            {
                Id = id,
                PitchId = pitchId,
                StartsAt = startsAt,
                EndsAt = endsAt,
                Reason = reason,
                CreatedById = current.RequiredId,
                CreatedByName = (await StaffAsync(token)).Name!,
                CreatedAt = now,
            };
            db.PitchBlocks.Add(block);
            var taken = await timetable.TakeAsync(pitchId, startsAt, endsAt, null, id, token);
            if (taken.Failed)
            {
                return taken.Error;
            }

            await audit.RecordAsync("pitchBlock.create", BlockSubject, id, null, Span(startsAt, endsAt, pitch), token);
            return block.ToView();
        }, cancellationToken);
    }

    public Task<Result> UnblockAsync(Guid blockId, CancellationToken cancellationToken) =>
        db.InTransactionAsync(async token =>
        {
            var block = await db.PitchBlocks.SingleOrDefaultAsync(row => row.Id == blockId, token);
            if (block is null)
            {
                return CommonErrors.NotFound;
            }

            var pitch = (await timetable.FindPitchAsync(block.PitchId, token))!;
            // Its row in the occupancy table goes with it.
            db.PitchBlocks.Remove(block);
            await db.SaveChangesAsync(token);
            await audit.RecordAsync("pitchBlock.delete", BlockSubject, blockId, null, Span(block.StartsAt, block.EndsAt, pitch), token);
            return Result.Ok;
        }, cancellationToken);

    private async Task<IReadOnlyList<PitchBookingHistory>> HistoryAsync(Guid bookingId, CancellationToken cancellationToken) =>
        await db.PitchBookingHistory.AsNoTracking()
            .Where(row => row.BookingId == bookingId).OrderBy(row => row.Id).ToListAsync(cancellationToken);

    /// <summary>What staff did that changed no status, from the audit log: who and when, never which values.</summary>
    private async Task<IReadOnlyList<AuditedStep>> AuditedAsync(Guid bookingId, CancellationToken cancellationToken)
    {
        var (id, actions) = (bookingId.ToString(), BookingEvents.Audited.Keys.ToList());
        return await (
            from entry in db.AuditEntries.AsNoTracking()
            join staff in db.Users on entry.ActorId equals staff.Id
            where entry.SubjectKind == Subject && entry.SubjectId == id && actions.Contains(entry.Action)
            orderby entry.At, entry.Id
            select new AuditedStep(entry.At, entry.Action, staff.Name)).ToListAsync(cancellationToken);
    }

    private static void Notify(
        PitchBooking booking, string kind, string reason, DateTimeOffset? previousStartsAt, bool needsAnswer, DateTimeOffset now)
    {
        booking.NoticeKind = kind;
        booking.NoticeReason = reason;
        booking.NoticeAt = now;
        booking.NoticePreviousStartsAt = previousStartsAt;
        booking.NoticeNeedsAnswer = needsAnswer;
    }

    /// <summary>For the audit log: which pitch and when, in its own time. Nothing about a person.</summary>
    private static string Span(PitchBooking booking, Pitch pitch) => Span(booking.StartsAt, booking.EndsAt, pitch);

    private static string Span(DateTimeOffset startsAt, DateTimeOffset endsAt, Pitch pitch)
    {
        var zone = ZonedTime.Zone(pitch.Facility!.TimeZone);
        var (startDate, startTime) = ZonedTime.ToLocal(startsAt, zone);
        var (endDate, endTime) = ZonedTime.ToLocal(endsAt, zone);
        return FormattableString.Invariant(
            $"{pitch.Slug} {startDate:yyyy-MM-dd} {startTime:HH\\:mm} to {(endDate == startDate ? "" : $"{endDate:yyyy-MM-dd} ")}{endTime:HH\\:mm}");
    }

    private async Task RecordPaymentAsync(PitchBooking booking, CancellationToken cancellationToken)
    {
        var payment = await payments.RecordOnSiteAsync(
            PaymentSubjectKinds.Pitch, booking.Id, booking.CustomerId, booking.TotalMinor, cancellationToken);
        booking.PaymentId = payment.Id;
        booking.Paid = true;
        await db.SaveChangesAsync(cancellationToken);
    }

    private async Task<BookingActor> StaffAsync(CancellationToken cancellationToken)
    {
        var id = current.RequiredId;
        var name = await db.Users.AsNoTracking().Where(user => user.Id == id).Select(user => user.Name).SingleAsync(cancellationToken);
        return BookingActor.Staff(name ?? "");
    }

    private Task<Result<PanelBooking>> ChangeAsync(
        Guid bookingId, int? version, Func<PitchBooking, DateTimeOffset, CancellationToken, Task<Result>> change, CancellationToken cancellationToken) =>
        version is null
            ? Task.FromResult<Result<PanelBooking>>(InputChecks.Fail("version", FieldErrors.Required))
            : ChangeAsync(bookingId, null, null, "", version, null, change, cancellationToken);

    /// <summary>
    /// The frame of every change to an existing booking: one transaction, the request claimed once where there is
    /// one, pitches and booking locked in the fixed order, and the version compared under the lock. Without a version
    /// the change is made whatever happened to the booking since the caller looked at it.
    /// </summary>
    private async Task<Result<PanelBooking>> ChangeAsync(
        Guid bookingId,
        string? scope,
        string? requestId,
        string fingerprint,
        int? version,
        Guid? otherPitchId,
        Func<PitchBooking, DateTimeOffset, CancellationToken, Task<Result>> change,
        CancellationToken cancellationToken)
    {
        var changed = await db.InTransactionAsync(async token =>
        {
            var pitchId = await db.PitchBookings.Where(row => row.Id == bookingId)
                .Select(row => (Guid?)row.PitchId).SingleOrDefaultAsync(token);
            if (pitchId is null)
            {
                return CommonErrors.NotFound;
            }

            if (scope is not null)
            {
                var claim = await requests.ClaimAsync(current.RequiredId, scope, requestId, fingerprint, bookingId, token);
                if (claim.Failed)
                {
                    return claim.Error;
                }

                if (claim.Value.Replayed)
                {
                    return Result.Ok;
                }
            }

            await timetable.LockPitchesAsync(otherPitchId is null ? [pitchId.Value] : [pitchId.Value, otherPitchId.Value], token);
            var booking = (await timetable.LockBookingAsync(bookingId, token))!;
            if (booking.Version != (version ?? booking.Version) || booking.PitchId != pitchId)
            {
                return CommonErrors.VersionConflict;
            }

            var result = await change(booking, time.Now(), token);
            if (!result.Failed)
            {
                await db.SaveChangesAsync(token);
            }

            return result;
        }, cancellationToken);
        return changed.Failed ? changed.Error : await FindAsync(bookingId, cancellationToken);
    }
}
