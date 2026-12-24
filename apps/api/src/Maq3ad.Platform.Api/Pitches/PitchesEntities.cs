using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Microsoft.AspNetCore.Identity;

namespace Maq3ad.Platform.Api.Pitches;

public sealed class Area
{
    public Guid Id { get; init; }

    public required string Slug { get; init; }

    public required Localized Name { get; set; }

    /// <summary>
    /// The city it is in. Clients group and filter by its English name, so the areas of one city spell it alike.
    /// </summary>
    public required Localized City { get; set; }

    public int SortOrder { get; set; }
}

/// <summary>A place with one or more pitches. Its time zone is the one every time of its pitches is meant in.</summary>
public sealed class Facility
{
    public Guid Id { get; init; }

    public required string Slug { get; init; }

    public required Localized Name { get; set; }

    public required Localized Address { get; set; }

    public Guid AreaId { get; set; }

    public Area? Area { get; init; }

    public required string TimeZone { get; set; }

    public string[] Amenities { get; set; } = [];

    public int SortOrder { get; set; }
}

public sealed class Pitch : IVersioned
{
    public Guid Id { get; init; }

    public required string Slug { get; init; }

    public Guid FacilityId { get; init; }

    public Facility? Facility { get; init; }

    public required Localized Name { get; set; }

    public required Localized Description { get; set; }

    public required string Sport { get; set; }

    public required string Surface { get; set; }

    public bool Indoor { get; set; }

    public int Players { get; set; }

    /// <summary>Off-peak price of a slot, before the service fee.</summary>
    public long PriceMinor { get; set; }

    public long PeakPriceMinor { get; set; }

    public int SlotMinutes { get; set; }

    public int MaxSlots { get; set; }

    public IReadOnlyList<OpeningHours> OpeningHours { get; set; } = [];

    public IReadOnlyList<PeakRule> PeakRules { get; set; } = [];

    public bool Active { get; set; } = true;

    public int SortOrder { get; set; }

    public int Version { get; set; }
}

public static class BookingSources
{
    public const string Online = "online";
    public const string Panel = "panel";
}

/// <summary>
/// A booking of consecutive slots. It keeps the prices, the fee and the cancellation window it was made under and
/// is never deleted; erasing a customer empties the personal columns and leaves the record.
/// </summary>
public sealed class PitchBooking : IVersioned
{
    public Guid Id { get; init; }

    public required string Code { get; init; }

    public Guid PitchId { get; set; }

    public Pitch? Pitch { get; init; }

    /// <summary>The account it belongs to, which an erasure empties but keeps; null for a walk-in entered by staff.</summary>
    public Guid? CustomerId { get; set; }

    public required string Source { get; init; }

    public required string Status { get; set; }

    public DateTimeOffset StartsAt { get; set; }

    public DateTimeOffset EndsAt { get; set; }

    public int Slots { get; init; }

    public long SubtotalMinor { get; set; }

    public long FeesMinor { get; set; }

    public long TotalMinor { get; init; }

    /// <summary>The cancellation window in force when the booking was made.</summary>
    public int CancelHoursBefore { get; init; }

    [PersonalData]
    public string? ContactName { get; set; }

    [PersonalData]
    public string? ContactPhone { get; set; }

    public int? Players { get; set; }

    [PersonalData]
    public string? Note { get; set; }

    public DateTimeOffset? HoldExpiresAt { get; set; }

    public DateTimeOffset? PaymentDueAt { get; set; }

    public Guid? PaymentId { get; set; }

    public bool Paid { get; set; }

    public long? RefundedMinor { get; set; }

    public string? NoticeKind { get; set; }

    [PersonalData]
    public string? NoticeReason { get; set; }

    public DateTimeOffset? NoticeAt { get; set; }

    public DateTimeOffset? NoticePreviousStartsAt { get; set; }

    public bool NoticeNeedsAnswer { get; set; }

    public string? TermsVersion { get; set; }

    public DateTimeOffset CreatedAt { get; init; }

    public DateTimeOffset? ConfirmedAt { get; set; }

    public DateTimeOffset? CancelledAt { get; set; }

    public int Version { get; set; }

    public List<PitchBookingLine> Lines { get; init; } = [];

    public void ClearNotice()
    {
        (NoticeKind, NoticeReason, NoticeAt, NoticePreviousStartsAt) = (null, null, null, null);
        NoticeNeedsAnswer = false;
    }

    public DateTimeOffset CancelDeadlineAt => PitchRules.CancelDeadline(StartsAt, CancelHoursBefore);

    /// <summary>What was paid and can be given back.</summary>
    public long PaidMinor => Paid ? TotalMinor : 0;

    /// <summary>
    /// The status as of now. The expiry worker writes deadlines down a few seconds late; everybody who reads or
    /// changes a booking in between already sees the status it is about to get.
    /// </summary>
    public string StatusAt(DateTimeOffset now) => Status switch
    {
        PitchBookingStatus.Held or PitchBookingStatus.PendingPayment when DeadlineAt <= now => PitchBookingStatus.Expired,
        PitchBookingStatus.Confirmed when EndsAt <= now => PitchBookingStatus.Completed,
        _ => Status,
    };

    /// <summary>
    /// Whether the customer can still accept a change made by staff or cancel because of it.
    /// <see cref="NoticeNeedsAnswer"/> only says that they have not: nothing is written down when the booking starts.
    /// </summary>
    public bool AwaitsAnswerAt(DateTimeOffset now) => PitchRules.AwaitsAnswer(NoticeNeedsAnswer, StatusAt(now), StartsAt, now);

    /// <summary>The moment an unpaid booking stops being held.</summary>
    public DateTimeOffset? DeadlineAt => Status switch
    {
        PitchBookingStatus.Held => HoldExpiresAt,
        PitchBookingStatus.PendingPayment => PaymentDueAt,
        _ => null,
    };
}

/// <summary>One slot of a booking with the price it was sold at.</summary>
public sealed class PitchBookingLine
{
    public Guid BookingId { get; init; }

    public int Position { get; init; }

    public DateTimeOffset StartsAt { get; set; }

    public required string LocalStart { get; set; }

    public bool Peak { get; set; }

    public long PriceMinor { get; set; }

    public long FeeMinor { get; set; }

    public long TotalMinor { get; set; }
}

/// <summary>One step of a booking, or a move that kept its status. Rows are only ever added.</summary>
public sealed class PitchBookingHistory
{
    public long Id { get; init; }

    public Guid BookingId { get; init; }

    public DateTimeOffset At { get; init; }

    public string? From { get; init; }

    public required string To { get; init; }

    public required string Actor { get; init; }

    /// <summary>The staff member; customers are never named here.</summary>
    public string? ActorName { get; init; }

    [PersonalData]
    public string? Reason { get; set; }

    /// <summary>
    /// True when the customer agreed to a time staff had moved the booking to. No step leads there, so it comes from
    /// nowhere; the only other rows without a <see cref="From"/> are the first ones, and no customer starts confirmed.
    /// </summary>
    public bool AcceptsChange => Actor == Actors.Customer && From is null && To == PitchBookingStatus.Confirmed;

    /// <summary>True for a decision of staff on whether the customer came. The clock's own completion is none.</summary>
    public bool DecidesAttendance => Actor == Actors.Staff && To is PitchBookingStatus.Completed or PitchBookingStatus.NoShow;
}

/// <summary>Time staff took off sale, for maintenance for instance.</summary>
public sealed class PitchBlock
{
    public Guid Id { get; init; }

    public Guid PitchId { get; init; }

    public DateTimeOffset StartsAt { get; init; }

    public DateTimeOffset EndsAt { get; init; }

    public required string Reason { get; init; }

    public Guid? CreatedById { get; init; }

    public required string CreatedByName { get; init; }

    public DateTimeOffset CreatedAt { get; init; }
}

/// <summary>
/// The time that is taken on a pitch, by a live booking or by a block. One table for both, so that a single
/// exclusion constraint refuses every overlap no matter who writes and when.
/// </summary>
public sealed class PitchOccupancy
{
    public const string NoOverlap = "EX_PitchOccupancies_NoOverlap";

    public Guid Id { get; init; }

    public Guid PitchId { get; set; }

    public DateTimeOffset StartsAt { get; set; }

    public DateTimeOffset EndsAt { get; set; }

    public Guid? BookingId { get; init; }

    public Guid? BlockId { get; init; }
}
