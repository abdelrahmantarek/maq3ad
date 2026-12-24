using System.Globalization;
using System.Text.Json;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Pitches;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Tests.Pitches;

/// <summary>
/// What the tests of the pitches share. Every test works on pitches of its own and starts at noon in Riyadh on
/// Tuesday 19 January 2027, so the tests of a class can share one database.
/// </summary>
public abstract class PitchTest
{
    protected const long OffPeakTotal = 31_500;
    protected const long PeakTotal = 47_250;

    protected static readonly TimeZoneInfo Riyadh = ZonedTime.Zone("Asia/Riyadh");

    protected static readonly DateTimeOffset Noon = Local("2027-01-19 12:00");

    private static readonly PeakRule[] EveningsAndWeekend =
        [new([0, 1, 2, 3, 4], "17:00", "24:00"), new([5, 6], "00:00", "24:00")];

    protected PitchTest(TestApp app)
    {
        App = app;
        app.Clock.SetUtcNow(Noon);
    }

    protected TestApp App { get; }

    /// <summary>"2027-01-20 18:00" on the clocks of Riyadh.</summary>
    protected static DateTimeOffset Local(string text)
    {
        var local = DateTime.ParseExact(text, "yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture);
        return ZonedTime.ToUtc(DateOnly.FromDateTime(local), TimeOnly.FromDateTime(local), Riyadh);
    }

    protected static string Id() => TestClient.NewRequestId();

    /// <summary>A pitch in a facility of its own: 300.00 off-peak, 450.00 in the evening and at the weekend, plus 5 %.</summary>
    protected async Task<Guid> PitchAsync(
        string opens = "08:00", string closes = "24:00", bool active = true, int maxSlots = 4,
        string sport = "football5", string name = "Test Pitch", string nameAr = "ملعب اختبار", bool indoor = false, int slotMinutes = 60,
        string timeZone = "Asia/Riyadh")
    {
        var id = Guid.NewGuid();
        var area = new Area { Id = Guid.NewGuid(), Slug = $"area-{id:N}", Name = new("منطقة", "Area"), City = new("الرياض", "Riyadh") };
        var facility = new Facility
        {
            Id = Guid.NewGuid(),
            Slug = $"facility-{id:N}",
            Name = new("منشأة اختبار", "Test Facility"),
            Address = new("عنوان", "Address"),
            AreaId = area.Id,
            TimeZone = timeZone,
            Amenities = ["parking", "lights"],
        };
        await App.DbAsync(async db =>
        {
            db.AddRange(area, facility, new Pitch
            {
                Id = id,
                Slug = $"pitch-{id:N}",
                FacilityId = facility.Id,
                Name = new(nameAr, name),
                Description = new("وصف", "Description"),
                Sport = sport,
                Surface = "turf",
                Indoor = indoor,
                Players = 10,
                PriceMinor = 30_000,
                PeakPriceMinor = 45_000,
                SlotMinutes = slotMinutes,
                MaxSlots = maxSlots,
                OpeningHours = [.. Enumerable.Range(0, 7).Select(day => new OpeningHours(day, opens, closes))],
                PeakRules = EveningsAndWeekend,
                Active = active,
            });
            await db.SaveChangesAsync();
        });
        return id;
    }

    protected static object HoldBody(Guid pitchId, DateTimeOffset startsAt, int slots = 1, string? requestId = null) =>
        new { pitchId, startsAt, slots, requestId = requestId ?? Id() };

    protected static object CheckoutBody(string? requestId = null, string name = "Test Player", string phone = "+447700900111", string? note = null) => new
    {
        contact = new { name, phone },
        players = 8,
        note,
        acceptance = new { terms = true, termsVersion = "2026-12-24.2" },
        requestId = requestId ?? Id(),
    };

    protected static async Task<PitchBookingView> HoldAsync(TestClient customer, Guid pitchId, DateTimeOffset startsAt, int slots = 1) =>
        (await customer.PostAsync("pitch-bookings", HoldBody(pitchId, startsAt, slots))).Read<PitchBookingView>(201);

    protected static async Task<PitchBookingView> CheckoutAsync(TestClient customer, Guid bookingId, string? note = null) =>
        (await customer.PostAsync($"pitch-bookings/{bookingId}/checkout", CheckoutBody(note: note))).Read<PitchBookingView>();

    protected static Task<ApiResponse> PayAsync(TestClient customer, PitchBookingView booking, string outcome = "succeed") =>
        customer.PostAsync($"payments/{booking.Payment!.Id}/demo", new { outcome, requestId = Id() });

    protected static async Task<PitchBookingView> ReadAsync(TestClient customer, Guid bookingId) =>
        (await customer.GetAsync($"pitch-bookings/{bookingId}")).Read<PitchBookingView>();

    /// <summary>A booking that was held, filled in and paid by this customer.</summary>
    protected static async Task<PitchBookingView> ConfirmAsync(
        TestClient customer, Guid pitchId, DateTimeOffset startsAt, int slots = 1, string? note = null)
    {
        var held = await HoldAsync(customer, pitchId, startsAt, slots);
        var pending = await CheckoutAsync(customer, held.Id, note);
        (await PayAsync(customer, pending)).Expect(200);
        return await ReadAsync(customer, held.Id);
    }

    protected static Task<ApiResponse> CancelAsync(TestClient customer, Guid bookingId, string? reason = null) =>
        customer.PostAsync($"pitch-bookings/{bookingId}/cancel", new { requestId = Id(), reason });

    protected static object ManualBody(
        Guid pitchId, DateTimeOffset startsAt, int slots = 1, bool paid = false, string? requestId = null, string name = "Walk In", string? note = null,
        string phone = "+447700900222") => new
        {
            pitchId,
            startsAt,
            slots,
            customer = new { name, phone },
            paid,
            note,
            informedOfPolicies = true,
            requestId = requestId ?? Id(),
        };

    protected static object MoveBody(DateTimeOffset startsAt, int version, Guid? pitchId = null, string reason = "Floodlights are out") =>
        new { pitchId, startsAt, reason, version, requestId = Id() };

    protected static object BlockBody(Guid pitchId, DateTimeOffset startsAt, DateTimeOffset endsAt, string? requestId = null) =>
        new { pitchId, startsAt, endsAt, reason = "New turf", requestId = requestId ?? Id() };

    /// <summary>The status of the slot that starts at this instant, as this caller sees it.</summary>
    protected static async Task<string> SlotStatusAsync(TestClient caller, Guid pitchId, DateTimeOffset startsAt)
    {
        var date = ZonedTime.LocalDate(startsAt, Riyadh);
        var availability = (await caller.GetAsync($"pitches/{pitchId}/availability?from={date:yyyy-MM-dd}&days=1")).Read<Availability>();
        return availability.Days.Single().Slots.Single(slot => slot.StartsAt == startsAt).Status;
    }

    /// <summary>What the exclusion constraint promises, checked on the rows themselves.</summary>
    protected async Task AssertNoOverlapAsync(Guid pitchId)
    {
        var taken = await App.DbAsync(db => db.PitchOccupancies.AsNoTracking()
            .Where(row => row.PitchId == pitchId).OrderBy(row => row.StartsAt).ToListAsync());
        Assert.All(taken.Zip(taken.Skip(1)), pair => Assert.True(pair.First.EndsAt <= pair.Second.StartsAt, "Two rows overlap."));
    }
}

internal static class JsonReading
{
    /// <summary>A property by path, e.g. <c>customer.phoneMasked</c>.</summary>
    public static JsonElement At(this ApiResponse response, string path) => response.Json.At(path);

    public static JsonElement At(this JsonElement json, string path) =>
        path.Split('.').Aggregate(json, (element, name) => element.GetProperty(name));

    public static string? Text(this ApiResponse response, string path) => response.At(path).GetString();

    public static long Number(this ApiResponse response, string path) => response.At(path).GetInt64();
}
