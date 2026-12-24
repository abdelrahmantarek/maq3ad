using System.ComponentModel.DataAnnotations;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Payments;

namespace Maq3ad.Platform.Api.Pitches;

// Catalogue

public sealed record AreaView(Guid Id, string Slug, Localized Name, Localized City);

public sealed record FacilityView(
    Guid Id, string Slug, Localized Name, AreaView Area, Localized Address, string TimeZone, IReadOnlyList<string> Amenities);

/// <summary>Prices are per slot and always carry the total with the service fee, which is the figure to show.</summary>
public record PitchSummary(
    Guid Id,
    string Slug,
    Localized Name,
    FacilityView Facility,
    string Sport,
    string Surface,
    bool Indoor,
    int Players,
    SlotPrice OffPeak,
    SlotPrice Peak,
    long FromTotalMinor,
    int FeeRatePercent,
    string Currency);

public sealed record PitchPolicy(int HoldMinutes, int PaymentMinutes, int CancelUntilHoursBefore, int BookAheadDays);

public sealed record PitchDetail : PitchSummary
{
    public PitchDetail(PitchSummary summary)
        : base(summary)
    {
    }

    public required Localized Description { get; init; }

    public required IReadOnlyList<OpeningHours> OpeningHours { get; init; }

    public required IReadOnlyList<PeakRule> PeakRules { get; init; }

    public required int SlotMinutes { get; init; }

    public required int MaxSlots { get; init; }

    public required PitchPolicy Policy { get; init; }

    public required DateTimeOffset ServerTime { get; init; }
}

public static class SlotStatus
{
    public const string Free = "free";
    public const string Taken = "taken";
    public const string Past = "past";
    public const string Blocked = "blocked";
    public const string Mine = "mine";
}

public sealed record Slot(
    DateTimeOffset StartsAt,
    DateTimeOffset EndsAt,
    string LocalStart,
    string LocalEnd,
    string Status,
    bool Peak,
    long PriceMinor,
    long FeeMinor,
    long TotalMinor);

public sealed record AvailabilityDay(DateOnly Date, int Weekday, bool Closed, IReadOnlyList<Slot> Slots);

public sealed record Availability(Guid PitchId, string TimeZone, IReadOnlyList<AvailabilityDay> Days, DateTimeOffset ServerTime);

// Bookings

public sealed record BookingLine(
    DateTimeOffset StartsAt, string LocalStart, bool Peak, long PriceMinor, long FeeMinor, long TotalMinor);

public sealed record PitchBookingView(
    Guid Id,
    string Code,
    string Status,
    PitchSummary Pitch,
    DateTimeOffset StartsAt,
    DateTimeOffset EndsAt,
    string TimeZone,
    int Slots,
    IReadOnlyList<BookingLine> Lines,
    Pricing Pricing,
    Contact? Contact,
    int? Players,
    string? Note,
    DateTimeOffset? HoldExpiresAt,
    DateTimeOffset? PaymentDueAt,
    PaymentInfo? Payment,
    DateTimeOffset CancelDeadlineAt,
    bool CancellableAfterPayment,
    bool CanCancel,
    bool CanReschedule,
    long RefundableMinor,
    long? RefundedMinor,
    ChangeNotice? ChangeNotice,
    string? TermsVersion,
    DateTimeOffset CreatedAt,
    DateTimeOffset? ConfirmedAt,
    DateTimeOffset? CancelledAt,
    int Version,
    DateTimeOffset ServerTime);

public sealed record CreatePitchBookingRequest(Guid? PitchId = null, DateTimeOffset? StartsAt = null, int? Slots = null, string? RequestId = null);

public sealed record PitchCheckoutRequest(
    Contact? Contact = null,
    int? Players = null,
    [StringLength(PitchLimits.NoteLength)] string? Note = null,
    Acceptance? Acceptance = null,
    string? RequestId = null);

public sealed record CancelBookingRequest(string? RequestId = null, [StringLength(PitchLimits.ReasonLength)] string? Reason = null);

public sealed record AcceptChangeRequest(string? RequestId = null);

public sealed record RescheduleRequest(DateTimeOffset? StartsAt = null, int? Version = null, string? RequestId = null);
