using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Payments;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>The places and pitches. Adds what is missing and leaves what staff changed alone.</summary>
internal sealed class PitchesCatalogueSeeder(PlatformDbContext db, IOptions<PlatformOptions> platform) : IDevelopmentSeeder
{
    public int Order => 22;

    public async Task SeedAsync(CancellationToken cancellationToken)
    {
        var areas = await db.Areas.Select(row => row.Slug).ToListAsync(cancellationToken);
        var facilities = await db.Facilities.Select(row => row.Slug).ToListAsync(cancellationToken);
        var pitches = await db.Pitches.Select(row => row.Slug).ToListAsync(cancellationToken);
        db.Areas.AddRange(PitchesCatalogue.Areas().Where(row => !areas.Contains(row.Slug)));
        db.Facilities.AddRange(PitchesCatalogue.Facilities(platform.Value.TimeZone).Where(row => !facilities.Contains(row.Slug)));
        db.Pitches.AddRange(PitchesCatalogue.Pitches().Where(row => !pitches.Contains(row.Slug)));
        await db.SaveChangesAsync(cancellationToken);
    }
}

/// <summary>When the steps of a sample booking were taken, all of them in the past.</summary>
internal sealed record SampleTimes(DateTimeOffset Created)
{
    public DateTimeOffset CheckedOut => Created.AddMinutes(2);

    public DateTimeOffset Paid => Created.AddMinutes(3);

    /// <summary>The last step that follows from the first one; attendance follows from the slot.</summary>
    public DateTimeOffset Cancelled => Created.AddMinutes(20);

    /// <summary>
    /// One to five days before the slot. Where that would leave a step for later, the booking was made within the
    /// last hours instead, long enough ago for every step.
    /// </summary>
    public static SampleTimes For(DateTimeOffset startsAt, double share, DateTimeOffset now)
    {
        var usual = new SampleTimes(startsAt.AddHours(-24 - (96 * share)));
        return usual.Cancelled <= now ? usual : new SampleTimes(now.AddMinutes(-30 - (600 * share)));
    }
}

/// <summary>
/// A month of past bookings and two weeks of coming ones, so that the calendar and the overview have something to
/// show. Every person in it is made up and every number is from the range reserved for fiction.
/// </summary>
internal sealed class PitchBookingsSeeder(
    PlatformDbContext db, TimeProvider time, IOptions<PitchesOptions> options, LegalTerms legal) : IDevelopmentSeeder
{
    private const int PastDays = 30;
    private const int ComingDays = 14;
    private const string DeskName = "مكتب الحجز";

    private static readonly string[] SampleNames =
    [
        "كريم ع.", "سلمى ح.", "عمر ف.", "نور م.", "يوسف ر.", "مريم س.", "حسام ط.", "ليلى ن.",
        "طارق ب.", "هنا ك.", "مازن ج.", "دينا و.", "آدم ش.", "رنا ز.", "زياد ق.", "فرح ل.",
    ];

    public int Order => 32;

    public async Task SeedAsync(CancellationToken cancellationToken)
    {
        if (await db.PitchBookings.AnyAsync(cancellationToken))
        {
            return;
        }

        var now = time.Now();
        var pitches = await PitchesCatalogueService.WithPlace(db.Pitches).OrderBy(pitch => pitch.SortOrder).ToListAsync(cancellationToken);
        if (pitches.Count == 0)
        {
            return;
        }

        var guests = SampleNames.Select((_, index) => AccountsService.NewGuest(now.AddDays(-PastDays - 6).AddMinutes(index), "ar")).ToList();
        db.Users.AddRange(guests);
        var blocks = Blocks(pitches, now);
        foreach (var pitch in pitches)
        {
            var today = ZonedTime.LocalDate(now, ZonedTime.Zone(pitch.Facility!.TimeZone));
            for (var day = -PastDays; day < ComingDays; day++)
            {
                Fill(pitch, today.AddDays(day), day, blocks, guests, now);
            }
        }

        await db.SaveChangesAsync(cancellationToken);
        await AddForMemberAsync(pitches, now, cancellationToken);
    }

    /// <summary>Two maintenance windows in the coming days.</summary>
    private List<PitchBlock> Blocks(List<Pitch> pitches, DateTimeOffset now)
    {
        var blocks = new List<PitchBlock>();
        foreach (var (slug, inDays, fromHour, toHour, reason) in new[]
        {
            ("nakheel-5", 3, 8, 12, "صيانة العشب الصناعي"),
            ("zaytoun-padel", 6, 8, 11, "صيانة التكييف"),
        })
        {
            if (pitches.SingleOrDefault(pitch => pitch.Slug == slug) is not { } pitch)
            {
                continue;
            }

            var zone = ZonedTime.Zone(pitch.Facility!.TimeZone);
            var date = ZonedTime.LocalDate(now, zone).AddDays(inDays);
            var block = new PitchBlock
            {
                Id = Guid.CreateVersion7(now),
                PitchId = pitch.Id,
                StartsAt = ZonedTime.ToUtc(date, new TimeOnly(fromHour, 0), zone),
                EndsAt = ZonedTime.ToUtc(date, new TimeOnly(toHour, 0), zone),
                Reason = reason,
                CreatedByName = DeskName,
                CreatedAt = now,
            };
            blocks.Add(block);
            db.PitchBlocks.Add(block);
            Occupy(pitch.Id, block.StartsAt, block.EndsAt, null, block.Id);
        }

        return blocks;
    }

    private void Fill(Pitch pitch, DateOnly date, int day, List<PitchBlock> blocks, List<AppUser> guests, DateTimeOffset now)
    {
        var slots = PitchRules.SlotsOn(date, pitch.TermsUnder(options.Value));
        for (var index = 0; index < slots.Count; index++)
        {
            var key = $"{pitch.Slug}|{day}|{index}";
            var slot = slots[index];
            // Busier at peak times, and emptier the further ahead the day is.
            var demand = (slot.Peak ? 0.5 : 0.22) * (day <= 0 ? 1 : 1 - (0.05 * day));
            if (Hash(key) >= demand || blocks.Any(block => block.PitchId == pitch.Id
                && block.StartsAt < slot.Time.EndsAt.AddHours(1) && block.EndsAt > slot.Time.StartsAt))
            {
                continue;
            }

            // The slots of a date may have a gap: the end of last night first, then the new day.
            var length = index + 1 < slots.Count && slots[index + 1].Time.StartsAt == slot.Time.EndsAt && Hash($"{key}|length") < 0.3 ? 2 : 1;
            Add(pitch, [.. slots.Skip(index).Take(length)], key, guests, now);
            index += length - 1;
        }
    }

    private void Add(Pitch pitch, IReadOnlyList<PricedSlot> slots, string key, List<AppUser> guests, DateTimeOffset now)
    {
        var person = (int)(Hash($"{key}|person") * SampleNames.Length);
        var online = Hash($"{key}|source") < 0.75;
        var fate = Hash($"{key}|fate");
        var over = slots[^1].Time.EndsAt <= now;
        var status = fate < 0.06 ? PitchBookingStatus.Cancelled
            : !over ? PitchBookingStatus.Confirmed
            : fate < 0.11 ? PitchBookingStatus.NoShow
            : PitchBookingStatus.Completed;
        var created = SampleTimes.For(slots[0].Time.StartsAt, Hash($"{key}|created"), now).Created;
        var booking = Booking(pitch, slots, online ? BookingSources.Online : BookingSources.Panel, status, created);
        booking.CustomerId = online ? guests[person].Id : null;
        booking.ContactName = SampleNames[person];
        booking.ContactPhone = $"+4477009{person:D5}";
        booking.Players = online ? pitch.Players : null;
        booking.TermsVersion = online ? legal.Info.TermsVersion : null;
        Finish(booking, paid: online || Hash($"{key}|paid") < 0.7);
    }

    /// <summary>Something to see for the member of the development accounts: one booking to come and one played.</summary>
    private async Task AddForMemberAsync(List<Pitch> pitches, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var member = await db.Users.SingleOrDefaultAsync(user => user.Email == AccountSeeder.MemberEmail, cancellationToken);
        if (member is null)
        {
            return;
        }

        foreach (var (pitch, day) in new[] { (pitches[0], 2), (pitches[^1], -7) })
        {
            var date = ZonedTime.LocalDate(now, ZonedTime.Zone(pitch.Facility!.TimeZone)).AddDays(day);
            var slots = PitchRules.SlotsOn(date, pitch.TermsUnder(options.Value));
            var (start, end) = (slots[0].Time.StartsAt, slots[^1].Time.EndsAt);
            var taken = await db.PitchOccupancies.AsNoTracking()
                .Where(row => row.PitchId == pitch.Id && row.StartsAt < end && row.EndsAt > start).ToListAsync(cancellationToken);
            var free = slots.LastOrDefault(slot => taken.All(row => row.StartsAt >= slot.Time.EndsAt || row.EndsAt <= slot.Time.StartsAt));
            if (free is null)
            {
                continue;
            }

            var booking = Booking(pitch, [free], BookingSources.Online,
                day > 0 ? PitchBookingStatus.Confirmed : PitchBookingStatus.Completed, now.AddDays(Math.Min(day, 0) - 1));
            booking.CustomerId = member.Id;
            booking.ContactName = member.Name ?? SampleNames[0];
            booking.ContactPhone = member.PhoneNumber ?? "+447700900000";
            booking.Players = pitch.Players;
            booking.TermsVersion = legal.Info.TermsVersion;
            Finish(booking, paid: true);
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    private PitchBooking Booking(Pitch pitch, IReadOnlyList<PricedSlot> slots, string source, string status, DateTimeOffset created) =>
        PitchRequests.NewBooking(Guid.CreateVersion7(created), pitch.Id, slots, source, status, options.Value, created);

    /// <summary>Gives a booking the payment, history and occupied time that its status implies.</summary>
    private void Finish(PitchBooking booking, bool paid)
    {
        var online = booking.Source == BookingSources.Online;
        var cancelled = booking.Status == PitchBookingStatus.Cancelled;
        var times = new SampleTimes(booking.CreatedAt);
        var confirmed = online ? times.Paid : times.Created;
        booking.ConfirmedAt = confirmed;
        booking.CancelledAt = cancelled ? times.Cancelled : null;
        booking.Paid = paid && !cancelled;
        booking.RefundedMinor = paid && cancelled ? booking.TotalMinor : null;
        db.PitchBookings.Add(booking);
        if (paid)
        {
            var payment = new Payment
            {
                Id = Guid.CreateVersion7(confirmed),
                Provider = online ? PaymentProviders.Demo : PaymentProviders.OnSite,
                SubjectKind = PaymentSubjectKinds.Pitch,
                SubjectId = booking.Id,
                CustomerId = booking.CustomerId,
                Status = cancelled ? PaymentStatuses.Refunded : PaymentStatuses.Succeeded,
                AmountMinor = booking.TotalMinor,
                Attempts = 1,
                CreatedAt = confirmed,
                SucceededAt = confirmed,
                RefundedAt = booking.CancelledAt,
            };
            db.Payments.Add(payment);
            booking.PaymentId = payment.Id;
        }

        var customer = online ? Actors.Customer : Actors.Staff;
        if (online)
        {
            Step(booking, times.Created, null, PitchBookingStatus.Held, customer);
            Step(booking, times.CheckedOut, PitchBookingStatus.Held, PitchBookingStatus.PendingPayment, customer);
            Step(booking, confirmed, PitchBookingStatus.PendingPayment, PitchBookingStatus.Confirmed, customer);
        }
        else
        {
            Step(booking, confirmed, null, PitchBookingStatus.Confirmed, customer);
        }

        switch (booking.Status)
        {
            case PitchBookingStatus.Cancelled:
                Step(booking, booking.CancelledAt!.Value, PitchBookingStatus.Confirmed, booking.Status, customer);
                return;
            case PitchBookingStatus.NoShow:
                Step(booking, booking.StartsAt.AddMinutes(20), PitchBookingStatus.Confirmed, booking.Status, Actors.Staff);
                break;
            case PitchBookingStatus.Completed:
                Step(booking, booking.EndsAt, PitchBookingStatus.Confirmed, booking.Status, Actors.System);
                break;
        }

        Occupy(booking.PitchId, booking.StartsAt, booking.EndsAt, booking.Id, null);
    }

    private void Step(PitchBooking booking, DateTimeOffset at, string? from, string to, string actor) =>
        db.PitchBookingHistory.Add(new PitchBookingHistory
        {
            BookingId = booking.Id,
            At = at,
            From = from,
            To = to,
            Actor = actor,
            ActorName = actor == Actors.Staff ? DeskName : null,
        });

    private void Occupy(Guid pitchId, DateTimeOffset startsAt, DateTimeOffset endsAt, Guid? bookingId, Guid? blockId) =>
        db.PitchOccupancies.Add(new PitchOccupancy
        {
            Id = Guid.CreateVersion7(startsAt),
            PitchId = pitchId,
            StartsAt = startsAt,
            EndsAt = endsAt,
            BookingId = bookingId,
            BlockId = blockId,
        });

    /// <summary>A number in [0, 1) that is always the same for the same text (FNV-1a with a final mix).</summary>
    private static double Hash(string text)
    {
        var hash = 2166136261u;
        foreach (var character in text)
        {
            hash = unchecked((hash ^ character) * 16777619u);
        }

        hash = unchecked((hash ^ (hash >> 16)) * 0x7feb352du);
        hash = unchecked((hash ^ (hash >> 15)) * 0x846ca68bu);
        return (hash ^ (hash >> 16)) / 4294967296d;
    }
}
