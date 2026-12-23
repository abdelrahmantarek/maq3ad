using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Payments;
using Maq3ad.Platform.Api.Pitches;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Pitches;

/// <summary>The sample data that the site and the panel are developed against.</summary>
public sealed class PitchSeedTests(SeededTestApp app) : IClassFixture<SeededTestApp>
{
    [Fact]
    public async Task The_eight_pitches_of_the_catalogue_can_be_booked()
    {
        var visitor = app.Visitor();

        var pitches = (await visitor.GetAsync("pitches")).At("items").EnumerateArray().ToList();

        Assert.Equal(["nakheel-5", "marsa-7", "zaytoun-padel", "rawda-tennis", "midan-basket", "nakheel-padel", "centre-5", "waterfront-tennis"],
            pitches.Select(row => row.At("slug").GetString()));
        foreach (var pitch in pitches)
        {
            var days = (await visitor.GetAsync($"pitches/{pitch.At("id").GetGuid()}/availability")).Read<Availability>().Days;
            Assert.Contains(days, day => day.Slots.Any(slot => slot.Status == "free"));
            Assert.Contains(days, day => day.Slots.Any(slot => slot.Status == "taken"));
        }
    }

    [Fact]
    public async Task Seeding_again_adds_nothing_and_keeps_what_staff_changed()
    {
        Task<(int, int, int, int, int)> CountAsync() => app.DbAsync(async db => (await db.Pitches.CountAsync(), await db.PitchBookings.CountAsync(),
            await db.PitchBlocks.CountAsync(), await db.PitchOccupancies.CountAsync(), await db.Users.CountAsync()));
        await app.DbAsync(db => db.Pitches.Where(row => row.Slug == "marsa-7").ExecuteUpdateAsync(set => set.SetProperty(row => row.PriceMinor, 51_000)));
        var before = await CountAsync();

        await app.UseAsync(async services =>
        {
            foreach (var seeder in services.GetServices<IDevelopmentSeeder>().OrderBy(seeder => seeder.Order))
            {
                await seeder.SeedAsync(CancellationToken.None);
            }
        });

        Assert.Equal(before, await CountAsync());
        Assert.Equal(51_000, await app.DbAsync(db => db.Pitches.Where(row => row.Slug == "marsa-7").Select(row => row.PriceMinor).SingleAsync()));
    }

    [Fact]
    public async Task The_sample_bookings_are_consistent()
    {
        var bookings = await app.DbAsync(db => db.PitchBookings.AsNoTracking().Include(row => row.Lines).ToListAsync());
        var occupied = await app.DbAsync(db => db.PitchOccupancies.AsNoTracking().Where(row => row.BookingId != null).ToDictionaryAsync(row => row.BookingId!.Value));
        var payments = await app.DbAsync(db => db.Payments.AsNoTracking().Where(row => row.SubjectKind == "pitch").ToDictionaryAsync(row => row.SubjectId));

        Assert.InRange(bookings.Count, 300, 4000);
        Assert.All(bookings, booking =>
        {
            Assert.Equal(booking.Slots, booking.Lines.Count);
            Assert.Equal(booking.TotalMinor, booking.Lines.Sum(line => line.TotalMinor));
            Assert.Equal((booking.StartsAt, booking.EndsAt), (booking.Lines.Min(line => line.StartsAt), booking.StartsAt.AddHours(booking.Slots)));
            Assert.Equal(booking.Status != PitchBookingStatus.Cancelled, occupied.ContainsKey(booking.Id));
            Assert.Equal(booking.Paid, payments.TryGetValue(booking.Id, out var payment) && payment.Status == "succeeded");
            // Ofcom keeps these numbers free for fiction.
            Assert.StartsWith("+447700900", booking.ContactPhone);
        });
        var history = await app.DbAsync(db => db.PitchBookingHistory.AsNoTracking().ToListAsync());
        AssertNothingFromTheFuture(bookings, history, payments.Values, app.Now);
        Assert.Contains(bookings, booking => booking.StartsAt < app.Now.AddDays(-28));
        Assert.Contains(bookings, booking => booking.StartsAt > app.Now.AddDays(10));
    }

    /// <summary>
    /// The samples depend on the time of day, and a mistake may show for a few minutes only. So every minute of a week
    /// is tried here instead of leaving it to the moment at which the tests run.
    /// </summary>
    [Fact]
    public void No_sample_booking_has_a_step_still_to_come()
    {
        var slot = new DateTimeOffset(2027, 1, 19, 16, 0, 0, TimeSpan.Zero);
        foreach (var share in new[] { 0, 0.013, 0.25, 0.5, 0.77, 0.999 })
        {
            for (var minute = -6 * 24 * 60; minute <= 24 * 60; minute++)
            {
                var now = slot.AddMinutes(minute);
                var times = SampleTimes.For(slot, share, now);

                DateTimeOffset[] steps = [times.Created, times.CheckedOut, times.Paid, times.Cancelled];
                Assert.True(steps.All(step => step <= now), $"{share}: seeded {minute} minutes from the slot, a step is late.");
                Assert.True(steps.All(step => step < slot), $"{share}: seeded {minute} minutes from the slot, a step comes after it.");
            }
        }
    }

    private static void AssertNothingFromTheFuture(
        IEnumerable<PitchBooking> bookings, IEnumerable<PitchBookingHistory> history, IEnumerable<Payment> payments, DateTimeOffset now)
    {
        var late = bookings.SelectMany(row => new[] { ("created", row.CreatedAt), ("confirmed", row.ConfirmedAt), ("cancelled", row.CancelledAt) })
            .Concat(history.Select(row => ($"history: {row.To}", (DateTimeOffset?)row.At)))
            .Concat(payments.SelectMany(row => new[] { ("payment created", row.CreatedAt), ("paid", row.SucceededAt), ("refunded", row.RefundedAt) }))
            .Where(step => step.Item2 > now)
            .Select(step => $"{step.Item1} {(step.Item2!.Value - now).TotalMinutes:0.0} min late")
            .ToList();
        Assert.True(late.Count == 0, $"Seeded at {now:O}: {string.Join(", ", late)}");
    }

    [Fact]
    public async Task The_calendar_the_overview_and_the_member_have_something_to_show()
    {
        var staff = await app.StaffAsync();
        var today = ZonedTime.LocalDate(app.Now, ZonedTime.Zone("Africa/Cairo"));

        var week = await staff.GetAsync($"calendar?from={today:yyyy-MM-dd}&days=7");
        Assert.Equal((8, 2), (week.At("resources").GetArrayLength(), week.At("blocks").GetArrayLength()));
        Assert.InRange(week.At("events").GetArrayLength(), 50, 1000);

        var overview = await staff.GetAsync("pitches/overview?days=30");
        Assert.InRange(overview.Number("totals.occupancyPercent"), 20, 70);
        Assert.True(overview.Number("totals.revenueMinor") > 0 && overview.Number("totals.noShow") > 0 && overview.Number("totals.cancelled") > 0);
        Assert.All(overview.At("byPitch").EnumerateArray(), row => Assert.True(row.At("bookings").GetInt32() > 0));

        var statuses = await app.DbAsync(db => db.PitchBookings
            .Where(row => db.Users.Any(user => user.Id == row.CustomerId && user.Email == AccountSeeder.MemberEmail))
            .Select(row => row.Status).OrderBy(status => status).ToListAsync());
        Assert.Equal(["completed", "confirmed"], statuses);
    }
}
