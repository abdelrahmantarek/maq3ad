using Maq3ad.Platform.Api.Common;

namespace Maq3ad.Platform.Api.Pitches;

public static class PitchBookingStatus
{
    public const string Held = "held";
    public const string PendingPayment = "pendingPayment";
    public const string Confirmed = "confirmed";
    public const string Cancelled = "cancelled";
    public const string Expired = "expired";
    public const string Completed = "completed";
    public const string NoShow = "noShow";

    public static readonly IReadOnlyList<string> All =
        [Held, PendingPayment, Confirmed, Cancelled, Expired, Completed, NoShow];

    /// <summary>Statuses that keep the time taken.</summary>
    public static readonly IReadOnlyList<string> Live = [Held, PendingPayment, Confirmed];

    /// <summary>Statuses of a slot that was sold, whatever happened on the day.</summary>
    public static readonly IReadOnlyList<string> Sold = [Confirmed, Completed, NoShow];

    public static bool IsUnpaid(string status) => status is Held or PendingPayment;
}

/// <summary>A price per slot; what people are shown is the total.</summary>
public sealed record SlotPrice(long PriceMinor, long FeeMinor, long TotalMinor);

/// <summary>A slot with its tariff.</summary>
public sealed record PricedSlot(SlotTime Time, bool Peak, SlotPrice Price);

/// <summary>Everything about a pitch that decides which slots exist and what they cost.</summary>
public sealed record PitchTerms(
    TimeZoneInfo Zone,
    IReadOnlyList<OpeningHours> OpeningHours,
    IReadOnlyList<PeakRule> PeakRules,
    int SlotMinutes,
    int MaxSlots,
    long PriceMinor,
    long PeakPriceMinor,
    int FeeRatePercent);

public enum StartProblem
{
    TooManySlots,
    InPast,
    TooFarAhead,
    OutsideOpeningHours,
    NotASlotStart,
}

/// <summary>The outcome of asking for consecutive slots: the slots, or the one reason they cannot be had.</summary>
public sealed record SlotRequest(IReadOnlyList<PricedSlot> Slots, StartProblem? Problem)
{
    public static SlotRequest Refused(StartProblem problem) => new([], problem);
}

/// <summary>Pure rules of pitch bookings: tariff, slots, deadlines and the state machine.</summary>
public static class PitchRules
{
    private static readonly Dictionary<string, string[]> Transitions = new()
    {
        [PitchBookingStatus.Held] = [PitchBookingStatus.PendingPayment, PitchBookingStatus.Expired, PitchBookingStatus.Cancelled],
        [PitchBookingStatus.PendingPayment] = [PitchBookingStatus.Confirmed, PitchBookingStatus.Expired, PitchBookingStatus.Cancelled],
        [PitchBookingStatus.Confirmed] = [PitchBookingStatus.Cancelled, PitchBookingStatus.Completed, PitchBookingStatus.NoShow],
        [PitchBookingStatus.Cancelled] = [],
        [PitchBookingStatus.Expired] = [],
        // By staff only: the clock takes everybody for present, and staff confirm or correct that afterwards.
        [PitchBookingStatus.Completed] = [PitchBookingStatus.Completed, PitchBookingStatus.NoShow],
        [PitchBookingStatus.NoShow] = [],
    };

    public static bool CanTransition(string from, string to) =>
        Transitions.TryGetValue(from, out var next) && next.Contains(to);

    /// <summary>The fee is rounded per slot, so the figures shown always add up to the total.</summary>
    public static SlotPrice PriceOf(long priceMinor, int feeRatePercent)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(priceMinor);
        ArgumentOutOfRangeException.ThrowIfNegative(feeRatePercent);
        var fee = Money.Fee(priceMinor, feeRatePercent);
        return new SlotPrice(priceMinor, fee, priceMinor + fee);
    }

    public static bool IsPeak(DateTimeOffset startsAt, PitchTerms terms)
    {
        var (date, clock) = ZonedTime.ToLocal(startsAt, terms.Zone);
        var weekday = (int)date.DayOfWeek;
        var minute = (clock.Hour * 60) + clock.Minute;
        return terms.PeakRules.Any(rule =>
        {
            var from = PlaceClock.Parse(rule.From);
            var to = PlaceClock.Parse(rule.To);
            if (to <= from)
            {
                to += PlaceClock.MinutesPerDay;
            }

            return (rule.Weekdays.Contains(weekday) && minute >= from && minute < to)
                || (rule.Weekdays.Contains((weekday + 6) % 7) && minute + PlaceClock.MinutesPerDay < to);
        });
    }

    /// <summary>Why a set of peak rules cannot be used, or null when it can.</summary>
    public static string? PeakProblem(IReadOnlyList<PeakRule> rules)
    {
        foreach (var rule in rules)
        {
            if (rule?.Weekdays is not { Length: > 0 }
                || rule.Weekdays.Any(d => d is < 0 or > 6)
                || rule.Weekdays.Distinct().Count() != rule.Weekdays.Length)
            {
                return "invalid_weekday";
            }

            if (!PlaceClock.TryParse(rule.From, allowEndOfDay: false, out var from)
                || !PlaceClock.TryParse(rule.To, allowEndOfDay: true, out var to)
                || from == to)
            {
                return "invalid_time";
            }
        }

        return null;
    }

    public static IReadOnlyList<PricedSlot> SlotsOn(DateOnly date, PitchTerms terms) =>
        [.. PitchHours.SlotsOn(date, terms.OpeningHours, terms.SlotMinutes, terms.Zone).Select(slot =>
        {
            var peak = IsPeak(slot.StartsAt, terms);
            return new PricedSlot(slot, peak, PriceOf(peak ? terms.PeakPriceMinor : terms.PriceMinor, terms.FeeRatePercent));
        })];

    /// <summary>The last local date that can be booked today.</summary>
    public static DateOnly LastBookableDate(DateTimeOffset now, int bookAheadDays, TimeZoneInfo zone) =>
        ZonedTime.LocalDate(now, zone).AddDays(bookAheadDays);

    /// <summary>
    /// The consecutive slots a request asks for. The start has to be the start of a slot of the pitch and every
    /// following slot has to begin where the previous one ended.
    /// </summary>
    public static SlotRequest Request(DateTimeOffset startsAt, int slots, PitchTerms terms, DateTimeOffset now, int bookAheadDays)
    {
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(slots);

        if (slots > terms.MaxSlots)
        {
            return SlotRequest.Refused(StartProblem.TooManySlots);
        }

        if (startsAt <= now)
        {
            return SlotRequest.Refused(StartProblem.InPast);
        }

        var date = ZonedTime.LocalDate(startsAt, terms.Zone);
        if (date > LastBookableDate(now, bookAheadDays, terms.Zone))
        {
            return SlotRequest.Refused(StartProblem.TooFarAhead);
        }

        List<PricedSlot> available = [.. SlotsOn(date, terms), .. SlotsOn(date.AddDays(1), terms)];
        var first = available.FindIndex(s => s.Time.StartsAt == startsAt);
        if (first < 0)
        {
            var open = available.Any(s => startsAt > s.Time.StartsAt && startsAt < s.Time.EndsAt);
            return SlotRequest.Refused(open ? StartProblem.NotASlotStart : StartProblem.OutsideOpeningHours);
        }

        var chosen = available.Skip(first).Take(slots).ToList();
        var connected = chosen.Zip(chosen.Skip(1)).All(pair => pair.First.Time.EndsAt == pair.Second.Time.StartsAt);
        return chosen.Count == slots && connected
            ? new SlotRequest(chosen, null)
            : SlotRequest.Refused(StartProblem.OutsideOpeningHours);
    }

    /// <summary>Counted in real hours before the start, so a clock change in between does not shift it.</summary>
    public static DateTimeOffset CancelDeadline(DateTimeOffset startsAt, int hoursBefore) => startsAt.AddHours(-hoursBefore);

    /// <summary>
    /// Whether a change made by staff still waits for the customer's answer. The choice between the new time and a
    /// full refund ends when the booking starts at that time: whoever said nothing keeps the booking.
    /// </summary>
    public static bool AwaitsAnswer(bool needsAnswer, string status, DateTimeOffset startsAt, DateTimeOffset now) =>
        needsAnswer && now < startsAt && status == PitchBookingStatus.Confirmed;

    /// <summary>
    /// A customer may drop an unpaid booking at any time, and a confirmed one until its deadline or for as long as
    /// a change made by staff is waiting for their answer.
    /// </summary>
    public static bool CustomerCanCancel(string status, DateTimeOffset now, DateTimeOffset cancelDeadline, bool awaitsAnswer) =>
        PitchBookingStatus.IsUnpaid(status)
        || (status == PitchBookingStatus.Confirmed && (awaitsAnswer || now <= cancelDeadline));

    /// <summary>A booking may change its time under the same conditions as cancelling it, and only before it starts.</summary>
    public static bool CustomerCanReschedule(string status, DateTimeOffset now, DateTimeOffset startsAt, DateTimeOffset cancelDeadline, bool awaitsAnswer) =>
        status == PitchBookingStatus.Confirmed
        && now < startsAt
        && CustomerCanCancel(status, now, cancelDeadline, awaitsAnswer);

    /// <summary>
    /// When recording attendance closes, or null while it is not open: it is from the start of a confirmed booking
    /// until some hours after its end, for as long as no member of staff has decided. A booking that was completed by
    /// the clock alone is still undecided.
    /// </summary>
    public static DateTimeOffset? AttendanceOpenUntil(
        string status, bool decided, DateTimeOffset now, DateTimeOffset startsAt, DateTimeOffset endsAt, int hoursAfterEnd)
    {
        var closesAt = endsAt.AddHours(hoursAfterEnd);
        var happened = status is PitchBookingStatus.Confirmed or PitchBookingStatus.Completed;
        return happened && !decided && startsAt <= now && now < closesAt ? closesAt : null;
    }

    /// <summary>Booked time over open time as a whole percentage.</summary>
    public static int OccupancyPercent(double bookedMinutes, double openMinutes) =>
        openMinutes <= 0 ? 0 : (int)Math.Round(Math.Clamp(bookedMinutes / openMinutes, 0, 1) * 100, MidpointRounding.AwayFromZero);

    /// <summary>Minutes of an interval that fall inside another one.</summary>
    public static double OverlapMinutes(DateTimeOffset aStart, DateTimeOffset aEnd, DateTimeOffset bStart, DateTimeOffset bEnd)
    {
        var start = aStart > bStart ? aStart : bStart;
        var end = aEnd < bEnd ? aEnd : bEnd;
        return end > start ? (end - start).TotalMinutes : 0;
    }
}
