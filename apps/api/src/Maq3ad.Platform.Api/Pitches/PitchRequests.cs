using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Errors;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>What customers and staff share when they ask for time on a pitch: the same rules and the same row.</summary>
internal static class PitchRequests
{
    /// <summary>The slots that were asked for, priced, or the reason they cannot be booked. Says nothing about who has them.</summary>
    public static Result<IReadOnlyList<PricedSlot>> Check(
        Pitch pitch, DateTimeOffset startsAt, int slots, PitchesOptions options, DateTimeOffset now)
    {
        if (!pitch.Active)
        {
            return PitchesErrors.PitchInactive;
        }

        var request = PitchRules.Request(startsAt, slots, pitch.TermsUnder(options), now, options.BookAheadDays);
        return request.Problem switch
        {
            null => Result<IReadOnlyList<PricedSlot>>.Of(request.Slots),
            StartProblem.TooManySlots => PitchesErrors.TooManySlots.With(("max", pitch.MaxSlots)),
            StartProblem.InPast => PitchesErrors.SlotInPast,
            StartProblem.TooFarAhead => PitchesErrors.TooFarAhead.With(("days", options.BookAheadDays)),
            StartProblem.NotASlotStart => PitchesErrors.InvalidSlotStart,
            _ => PitchesErrors.OutsideOpeningHours,
        };
    }

    /// <summary>
    /// Adds the checks of a contact to the others, so that a form hears about all of its fields at once. Returns the
    /// contact as it may be stored, before demo mode; it is only meaningful when no check failed.
    /// </summary>
    /// <param name="checks">The checks of the whole form.</param>
    /// <param name="contact">As typed.</param>
    /// <param name="prefix">Where the contact is in the request, e.g. <c>contact.</c>; empty when it is the request.</param>
    public static Contact CheckContact(InputChecks checks, Contact? contact, string prefix)
    {
        var phone = Phones.Normalize(contact?.Phone);
        checks.Text(contact?.Name, $"{prefix}name", AppUser.NameLength)
            .That(phone is not null, $"{prefix}phone", FieldErrors.InvalidPhone);
        return new Contact(contact?.Name?.Trim() ?? "", phone ?? "");
    }

    /// <summary>A booking with a snapshot of today's prices and policy.</summary>
    public static PitchBooking NewBooking(
        Guid id, Guid pitchId, IReadOnlyList<PricedSlot> slots, string source, string status, PitchesOptions options, DateTimeOffset now) => new()
        {
            Id = id,
            Code = ReferenceCodes.New(ReferenceCodes.PitchBooking),
            PitchId = pitchId,
            Source = source,
            Status = status,
            StartsAt = slots[0].Time.StartsAt,
            EndsAt = slots[^1].Time.EndsAt,
            Slots = slots.Count,
            SubtotalMinor = slots.Sum(slot => slot.Price.PriceMinor),
            FeesMinor = slots.Sum(slot => slot.Price.FeeMinor),
            TotalMinor = slots.Sum(slot => slot.Price.TotalMinor),
            CancelHoursBefore = options.CancelUntilHoursBefore,
            CreatedAt = now,
            Lines = [.. slots.Select((slot, position) => new PitchBookingLine
            {
                BookingId = id,
                Position = position,
                StartsAt = slot.Time.StartsAt,
                LocalStart = slot.Time.LocalStart,
                Peak = slot.Peak,
                PriceMinor = slot.Price.PriceMinor,
                FeeMinor = slot.Price.FeeMinor,
                TotalMinor = slot.Price.TotalMinor,
            })],
        };

    /// <summary>New times with the prices the booking was sold at: a change by staff never costs or saves anything.</summary>
    public static void Retime(PitchBooking booking, IReadOnlyList<PricedSlot> slots)
    {
        booking.StartsAt = slots[0].Time.StartsAt;
        booking.EndsAt = slots[^1].Time.EndsAt;
        foreach (var (line, slot) in booking.Lines.OrderBy(line => line.Position).Zip(slots))
        {
            line.StartsAt = slot.Time.StartsAt;
            line.LocalStart = slot.Time.LocalStart;
        }
    }

    /// <summary>New times with their own prices, which add up to the same total.</summary>
    public static void Reprice(PitchBooking booking, IReadOnlyList<PricedSlot> slots)
    {
        Retime(booking, slots);
        foreach (var (line, slot) in booking.Lines.OrderBy(line => line.Position).Zip(slots))
        {
            line.Peak = slot.Peak;
            line.PriceMinor = slot.Price.PriceMinor;
            line.FeeMinor = slot.Price.FeeMinor;
            line.TotalMinor = slot.Price.TotalMinor;
        }

        booking.SubtotalMinor = slots.Sum(slot => slot.Price.PriceMinor);
        booking.FeesMinor = slots.Sum(slot => slot.Price.FeeMinor);
    }
}
