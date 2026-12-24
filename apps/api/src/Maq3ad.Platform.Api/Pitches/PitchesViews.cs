using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Payments;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>Entities to contract records.</summary>
internal static class PitchesViews
{
    public static AreaView ToView(this Area area) => new(area.Id, area.Slug, area.Name, area.City);

    public static FacilityView ToView(this Facility facility) => new(
        facility.Id, facility.Slug, facility.Name, facility.Area!.ToView(), facility.Address, facility.TimeZone, facility.Amenities);

    public static PitchSummary ToSummary(this Pitch pitch, PitchesOptions options)
    {
        var offPeak = PitchRules.PriceOf(pitch.PriceMinor, options.FeeRatePercent);
        var peak = PitchRules.PriceOf(pitch.PeakPriceMinor, options.FeeRatePercent);
        return new PitchSummary(
            pitch.Id,
            pitch.Slug,
            pitch.Name,
            pitch.Facility!.ToView(),
            pitch.Sport,
            pitch.Surface,
            pitch.Indoor,
            pitch.Players,
            offPeak,
            peak,
            Math.Min(offPeak.TotalMinor, peak.TotalMinor),
            options.FeeRatePercent,
            Money.Currency);
    }

    public static PitchDetail ToDetail(this Pitch pitch, PitchesOptions options, DateTimeOffset now) => new(pitch.ToSummary(options))
    {
        Description = pitch.Description,
        OpeningHours = pitch.OpeningHours,
        PeakRules = pitch.PeakRules,
        SlotMinutes = pitch.SlotMinutes,
        MaxSlots = pitch.MaxSlots,
        Policy = options.Policy,
        ServerTime = now,
    };

    /// <summary>What staff changed. Once the booking is over there is nothing left to answer.</summary>
    public static ChangeNotice? Notice(this PitchBooking booking, DateTimeOffset now) => booking.NoticeKind is null
        ? null
        : new ChangeNotice(
            booking.NoticeKind, booking.NoticeReason ?? "", booking.NoticeAt!.Value, booking.NoticePreviousStartsAt, booking.AwaitsAnswerAt(now));

    /// <summary>
    /// The payment to show: one that waited for a booking that has expired can no longer be paid, whether or not the
    /// worker has written that down yet.
    /// </summary>
    private static PaymentInfo? Shown(PaymentInfo? payment, string status) =>
        payment is { Status: PaymentStatuses.Pending } && status == PitchBookingStatus.Expired
            ? payment with { Status = PaymentStatuses.Cancelled }
            : payment;

    /// <summary>When recording attendance closes, or null while staff cannot record it.</summary>
    public static DateTimeOffset? AttendanceOpenUntil(
        this PitchBooking booking, IEnumerable<PitchBookingHistory> history, PitchesOptions options, DateTimeOffset now) =>
        PitchRules.AttendanceOpenUntil(
            booking.StatusAt(now), history.Any(row => row.DecidesAttendance), now, booking.StartsAt, booking.EndsAt, options.AttendanceHoursAfterEnd);

    /// <summary>A booking as its customer sees it, with everything that depends on the time worked out.</summary>
    public static PitchBookingView ToView(this PitchBooking booking, PaymentInfo? payment, PitchesOptions options, DateTimeOffset now)
    {
        var status = booking.StatusAt(now);
        var canCancel = PitchRules.CustomerCanCancel(status, now, booking.CancelDeadlineAt, booking.AwaitsAnswerAt(now));
        return new PitchBookingView(
            booking.Id,
            booking.Code,
            status,
            booking.Pitch!.ToSummary(options),
            booking.StartsAt,
            booking.EndsAt,
            booking.Pitch!.Facility!.TimeZone,
            booking.Slots,
            [.. booking.Lines.Select(line => new BookingLine(
                line.StartsAt, line.LocalStart, line.Peak, line.PriceMinor, line.FeeMinor, line.TotalMinor))],
            Pricing.Of(booking.SubtotalMinor, booking.FeesMinor),
            booking.ContactName is null ? null : new Contact(booking.ContactName, booking.ContactPhone ?? ""),
            booking.Players,
            booking.Note,
            status == PitchBookingStatus.Held ? booking.HoldExpiresAt : null,
            status == PitchBookingStatus.PendingPayment ? booking.PaymentDueAt : null,
            Shown(payment, status),
            booking.CancelDeadlineAt,
            now <= booking.CancelDeadlineAt,
            canCancel,
            PitchRules.CustomerCanReschedule(status, now, booking.StartsAt, booking.CancelDeadlineAt, booking.AwaitsAnswerAt(now)),
            canCancel ? booking.PaidMinor : 0,
            booking.RefundedMinor,
            booking.Notice(now),
            booking.TermsVersion,
            booking.CreatedAt,
            booking.ConfirmedAt,
            booking.CancelledAt,
            booking.Version,
            now);
    }

    public static PanelPitch ToPanelView(this Pitch pitch, PitchesOptions options) => new(pitch.ToSummary(options))
    {
        Description = pitch.Description,
        Active = pitch.Active,
        OpeningHours = pitch.OpeningHours,
        PeakRules = pitch.PeakRules,
        SlotMinutes = pitch.SlotMinutes,
        MaxSlots = pitch.MaxSlots,
        BookAheadDays = options.BookAheadDays,
        Version = pitch.Version,
    };

    public static PanelBlock ToView(this PitchBlock block) =>
        new(block.Id, block.PitchId, block.StartsAt, block.EndsAt, block.Reason, block.CreatedByName);

    /// <summary>A booking in the staff's calendar and lists. Phones are masked; revealing one is a separate, audited call.</summary>
    public static PanelBookingEvent ToEvent(this PitchBooking booking, DateTimeOffset now)
    {
        var status = booking.StatusAt(now);
        return new PanelBookingEvent(
            booking.Id,
            booking.Code,
            booking.PitchId,
            booking.StartsAt,
            booking.EndsAt,
            booking.Slots,
            status,
            booking.Source,
            // Nobody has given a name while it is only held; afterwards the name may have been erased.
            booking.ContactName is null ? null : PanelCustomerRef.From(booking.CustomerId, new Contact(booking.ContactName, booking.ContactPhone ?? "")),
            booking.TotalMinor,
            booking.Paid,
            PitchBookingStatus.IsUnpaid(status) ? booking.DeadlineAt : null,
            booking.Note,
            booking.Version);
    }

    public static PanelBooking ToPanelView(
        this PitchBooking booking, PaymentInfo? payment, IReadOnlyList<PitchBookingHistory> history, IReadOnlyList<AuditedStep> audited,
        PitchesOptions options, DateTimeOffset now)
    {
        var summary = booking.ToEvent(now);
        return new PanelBooking(summary)
        {
            Pitch = new PanelPitchRef(booking.PitchId, booking.Pitch!.Name, booking.Pitch.Facility!.Name),
            TimeZone = booking.Pitch.Facility.TimeZone,
            Pricing = Pricing.Of(booking.SubtotalMinor, booking.FeesMinor),
            Players = booking.Players,
            Payment = Shown(payment, summary.Status),
            RefundableMinor = PitchRules.CanTransition(summary.Status, PitchBookingStatus.Cancelled) ? booking.PaidMinor : 0,
            RefundedMinor = booking.RefundedMinor,
            CreatedAt = booking.CreatedAt,
            ConfirmedAt = booking.ConfirmedAt,
            CancelledAt = booking.CancelledAt,
            AttendanceOpenUntil = booking.AttendanceOpenUntil(history, options, now),
            History = Tell(history, audited),
        };
    }

    /// <summary>The steps of a booking with what happened between them, oldest first.</summary>
    private static List<BookingHistoryEntry> Tell(IReadOnlyList<PitchBookingHistory> history, IReadOnlyList<AuditedStep> audited)
    {
        var steps = history.Select(row => row.AcceptsChange
            ? new BookingHistoryEntry(row.At, row.To, row.To, row.Actor, row.ActorName, row.Reason, BookingEvents.ChangeAccepted)
            : new BookingHistoryEntry(row.At, row.From, row.To, row.Actor, row.ActorName, row.Reason)).ToList();
        foreach (var (at, action, actorName) in audited)
        {
            // Every booking starts with a step, so there is always one before it.
            var next = steps.FindLastIndex(step => step.At <= at) + 1;
            var status = steps[Math.Max(next - 1, 0)].To;
            steps.Insert(next, new BookingHistoryEntry(at, status, status, Actors.Staff, actorName, null, BookingEvents.Audited[action]));
        }

        return steps;
    }
}
