using System.ComponentModel.DataAnnotations;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Payments;

namespace Maq3ad.Platform.Api.Pitches;

public record PanelBookingEvent(
    Guid Id,
    string Code,
    Guid PitchId,
    DateTimeOffset StartsAt,
    DateTimeOffset EndsAt,
    int Slots,
    string Status,
    string Source,
    PanelCustomerRef? Customer,
    long TotalMinor,
    bool Paid,
    DateTimeOffset? DeadlineAt,
    string? Note,
    int Version);

public sealed record PanelBlock(Guid Id, Guid PitchId, DateTimeOffset StartsAt, DateTimeOffset EndsAt, string Reason, string CreatedBy);

public sealed record ResourceHours(DateOnly Date, string? Opens, string? Closes);

public sealed record PanelResource(
    Guid PitchId, Localized Name, Localized Facility, string Sport, bool Active, int SlotMinutes, IReadOnlyList<ResourceHours> Hours);

public sealed record PanelCalendar(
    string TimeZone,
    DateOnly From,
    int Days,
    DateTimeOffset ServerTime,
    IReadOnlyList<PanelResource> Resources,
    IReadOnlyList<PanelBookingEvent> Events,
    IReadOnlyList<PanelBlock> Blocks);

public sealed record MonthDay(DateOnly Date, int Bookings, long RevenueMinor, int Blocks);

public sealed record PanelMonth(string TimeZone, IReadOnlyList<MonthDay> Days);

/// <summary>A step of a booking, or with an <paramref name="Event"/> something that left its status as it was.</summary>
public sealed record BookingHistoryEntry(
    DateTimeOffset At, string? From, string To, string Actor, string? ActorName, string? Reason, string? Event = null);

/// <summary>Something the audit log knows about a booking.</summary>
internal readonly record struct AuditedStep(DateTimeOffset At, string Action, string? ActorName);

public static class BookingEvents
{
    public const string Paid = "paid";
    public const string ContactCorrected = "contactCorrected";
    public const string ChangeAccepted = "changeAccepted";

    /// <summary>What the audit log alone knows about a booking and staff want to see on it, by its action there.</summary>
    internal static readonly IReadOnlyDictionary<string, string> Audited = new Dictionary<string, string>
    {
        ["pitchBooking.markPaid"] = Paid,
        ["pitchBooking.correctContact"] = ContactCorrected,
    };
}

public sealed record PanelPitchRef(Guid Id, Localized Name, Localized Facility);

public sealed record PanelBooking : PanelBookingEvent
{
    public PanelBooking(PanelBookingEvent summary)
        : base(summary)
    {
    }

    public required PanelPitchRef Pitch { get; init; }

    public required string TimeZone { get; init; }

    public required Pricing Pricing { get; init; }

    public required int? Players { get; init; }

    public required PaymentInfo? Payment { get; init; }

    public required long RefundableMinor { get; init; }

    public required long? RefundedMinor { get; init; }

    public required DateTimeOffset CreatedAt { get; init; }

    public required DateTimeOffset? ConfirmedAt { get; init; }

    public required DateTimeOffset? CancelledAt { get; init; }

    /// <summary>When recording attendance closes; null while it cannot be recorded.</summary>
    public required DateTimeOffset? AttendanceOpenUntil { get; init; }

    public required IReadOnlyList<BookingHistoryEntry> History { get; init; }
}

public sealed record PanelBookingSearch(
    [StringLength(80)] string? Q = null,
    IReadOnlyList<string>? Status = null,
    Guid? PitchId = null,
    DateOnly? From = null,
    DateOnly? To = null,
    int? Page = null,
    int? PageSize = null);

public sealed record PanelCreateBookingRequest(
    Guid? PitchId = null,
    DateTimeOffset? StartsAt = null,
    int? Slots = null,
    Contact? Customer = null,
    bool? Paid = null,
    [StringLength(PitchLimits.NoteLength)] string? Note = null,
    bool? InformedOfPolicies = null,
    string? RequestId = null);

public sealed record PanelMoveRequest(
    Guid? PitchId = null,
    DateTimeOffset? StartsAt = null,
    [StringLength(PitchLimits.ReasonLength)] string? Reason = null,
    int? Version = null,
    string? RequestId = null);

public sealed record PanelCancelRequest(
    [StringLength(PitchLimits.ReasonLength)] string? Reason = null, int? Version = null, string? RequestId = null);

public sealed record VersionedRequest(int? Version = null);

public sealed record RevealedPhone(string Phone);

public sealed record PanelContactCorrection(string? Name = null, string? Phone = null, int? Version = null);

public sealed record PanelBlockRequest(
    Guid? PitchId = null,
    DateTimeOffset? StartsAt = null,
    DateTimeOffset? EndsAt = null,
    [StringLength(PitchLimits.ReasonLength)] string? Reason = null,
    string? RequestId = null);

public sealed record PanelPitch : PitchSummary
{
    public PanelPitch(PitchSummary summary)
        : base(summary)
    {
    }

    public required Localized Description { get; init; }

    public required bool Active { get; init; }

    public required IReadOnlyList<OpeningHours> OpeningHours { get; init; }

    public required IReadOnlyList<PeakRule> PeakRules { get; init; }

    public required int SlotMinutes { get; init; }

    /// <summary>The longest booking, in slots.</summary>
    public required int MaxSlots { get; init; }

    /// <summary>How far ahead bookings are taken, by staff as well.</summary>
    public required int BookAheadDays { get; init; }

    public required int Version { get; init; }
}

public sealed record NewAreaRequest(Localized? Name = null, Localized? City = null, string? RequestId = null);

/// <summary>Only what is given changes.</summary>
public sealed record AreaChanges(Localized? Name = null, Localized? City = null);

public sealed record NewFacilityRequest(
    Localized? Name = null,
    Localized? Address = null,
    Guid? AreaId = null,
    IReadOnlyList<string>? Amenities = null,
    string? RequestId = null);

/// <summary>Only what is given changes.</summary>
public sealed record FacilityChanges(
    Localized? Name = null, Localized? Address = null, Guid? AreaId = null, IReadOnlyList<string>? Amenities = null);

/// <summary>What staff decide about a pitch, for a new one and for a change alike.</summary>
public interface IPitchFields
{
    Localized? Name { get; }

    Localized? Description { get; }

    string? Sport { get; }

    string? Surface { get; }

    int? Players { get; }

    long? PriceMinor { get; }

    long? PeakPriceMinor { get; }

    int? SlotMinutes { get; }

    int? MaxSlots { get; }

    IReadOnlyList<OpeningHours>? OpeningHours { get; }

    IReadOnlyList<PeakRule>? PeakRules { get; }
}

public sealed record NewPitchRequest(
    Guid? FacilityId = null,
    Localized? Name = null,
    Localized? Description = null,
    string? Sport = null,
    string? Surface = null,
    bool? Indoor = null,
    int? Players = null,
    long? PriceMinor = null,
    long? PeakPriceMinor = null,
    int? SlotMinutes = null,
    int? MaxSlots = null,
    IReadOnlyList<OpeningHours>? OpeningHours = null,
    IReadOnlyList<PeakRule>? PeakRules = null,
    string? RequestId = null) : IPitchFields;

/// <summary>Only what is given changes.</summary>
public sealed record PanelPitchUpdate(
    Localized? Name = null,
    Localized? Description = null,
    string? Sport = null,
    string? Surface = null,
    bool? Indoor = null,
    int? Players = null,
    long? PriceMinor = null,
    long? PeakPriceMinor = null,
    int? SlotMinutes = null,
    int? MaxSlots = null,
    bool? Active = null,
    IReadOnlyList<OpeningHours>? OpeningHours = null,
    IReadOnlyList<PeakRule>? PeakRules = null,
    int? Version = null) : IPitchFields;

public sealed record OverviewTotals(int Bookings, long RevenueMinor, int Cancelled, int NoShow, int OccupancyPercent);

public sealed record OverviewDay(DateOnly Date, int Bookings, long RevenueMinor);

public sealed record OverviewPitch(Guid PitchId, Localized Name, int Bookings, long RevenueMinor, int OccupancyPercent);

public sealed record OverviewHour(int Hour, int Bookings);

public sealed record PitchesOverview(
    DateOnly From,
    DateOnly To,
    string Currency,
    OverviewTotals Totals,
    IReadOnlyList<OverviewDay> ByDay,
    IReadOnlyList<OverviewPitch> ByPitch,
    IReadOnlyList<OverviewHour> ByHour);
