using Maq3ad.Platform.Api.Common;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>Section <c>Pitches</c>: the booking policy. The defaults are the ones the terms describe.</summary>
public sealed class PitchesOptions
{
    public const string Section = "Pitches";

    /// <summary>How long chosen slots stay reserved while the customer fills in the details.</summary>
    public int HoldMinutes { get; set; } = 10;

    /// <summary>How long a booking waits for its payment after checkout.</summary>
    public int PaymentMinutes { get; set; } = 5;

    public int CancelUntilHoursBefore { get; set; } = 6;

    public int BookAheadDays { get; set; } = 14;

    public int FeeRatePercent { get; set; } = 5;

    /// <summary>Unpaid bookings one customer may have at a time.</summary>
    public int MaxUnpaidBookings { get; set; } = 2;

    /// <summary>How long after the end of a booking staff may still record who came.</summary>
    public int AttendanceHoursAfterEnd { get; set; } = 24;

    public PitchPolicy Policy => new(HoldMinutes, PaymentMinutes, CancelUntilHoursBefore, BookAheadDays);

    internal static IEnumerable<string> Check(PitchesOptions options, IHostEnvironment environment)
    {
        if (options.HoldMinutes < 1 || options.PaymentMinutes < 1 || options.MaxUnpaidBookings < 1)
        {
            yield return "Pitches:HoldMinutes, PaymentMinutes and MaxUnpaidBookings must be at least 1.";
        }

        if (options.CancelUntilHoursBefore < 0 || options.FeeRatePercent is < 0 or > 100)
        {
            yield return "Pitches:CancelUntilHoursBefore cannot be negative and FeeRatePercent is between 0 and 100.";
        }

        if (options.AttendanceHoursAfterEnd is < 0 or > 168)
        {
            yield return "Pitches:AttendanceHoursAfterEnd is between 0 and 168.";
        }

        if (options.BookAheadDays is < 1 or > 365)
        {
            yield return "Pitches:BookAheadDays is between 1 and 365.";
        }
    }
}

/// <summary>Lengths shared by the columns and the input checks.</summary>
public static class PitchLimits
{
    public const int NoteLength = 200;
    public const int ReasonLength = 200;
    public const int MaxPlayers = 50;
    public const int MaxAvailabilityDays = 14;
    public const int MaxBlockDays = 31;
}

internal static class PitchTermsFactory
{
    /// <summary>The rules of a pitch under the current policy. The facility has to be loaded.</summary>
    public static PitchTerms TermsUnder(this Pitch pitch, PitchesOptions options) => new(
        ZonedTime.Zone(pitch.Facility!.TimeZone),
        pitch.OpeningHours,
        pitch.PeakRules,
        pitch.SlotMinutes,
        pitch.MaxSlots,
        pitch.PriceMinor,
        pitch.PeakPriceMinor,
        options.FeeRatePercent);
}
