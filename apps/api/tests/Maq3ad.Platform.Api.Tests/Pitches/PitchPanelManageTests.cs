using System.Text.Json;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Pitches;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Tests.Pitches;

/// <summary>Areas, facilities and pitches made and changed in the panel.</summary>
public sealed class PitchPanelManageTests(TestApp app) : PitchTest(app), IClassFixture<TestApp>
{
    private static readonly DateTimeOffset Ten = Local("2027-01-20 10:00");

    private static object Text(string ar, string en) => new { ar, en };

    private static Dictionary<string, object?> AreaBody(string en = "Waterfront", string? requestId = null) =>
        new() { ["name"] = Text("الواجهة البحرية", en), ["city"] = Text(" جدة ", " Jeddah "), ["requestId"] = requestId ?? Id() };

    private static Dictionary<string, object?> FacilityBody(Guid areaId, string en = "Waterfront Sports Park") => new()
    {
        ["name"] = Text("مجمع الواجهة الرياضي", en),
        ["address"] = Text("الواجهة البحرية، جدة", "Waterfront, Jeddah"),
        ["areaId"] = areaId,
        ["amenities"] = new[] { "wifi", "parking", "lights" },
        ["requestId"] = Id(),
    };

    private static Dictionary<string, object?> PitchBody(Guid facilityId, string en = "Marsa Club") => new()
    {
        ["facilityId"] = facilityId,
        ["name"] = Text(" نادي المرسى ", $" {en} "),
        ["description"] = Text("ملعب واسع.\nإضاءة ليلية.", "A wide pitch.\nFloodlit."),
        ["sport"] = "football7",
        ["surface"] = "turf",
        ["indoor"] = false,
        ["players"] = 14,
        ["priceMinor"] = 30_000,
        ["peakPriceMinor"] = 45_000,
        ["slotMinutes"] = 60,
        ["maxSlots"] = 3,
        ["openingHours"] = Enumerable.Range(0, 7).Reverse().Select(weekday => new { weekday, opens = "08:00", closes = "24:00" }).ToArray(),
        ["peakRules"] = new[] { new { weekdays = new[] { 0, 1, 2, 3, 4 }, from = "17:00", to = "24:00" } },
        ["requestId"] = Id(),
    };

    private static async Task<Guid> CreatedAsync(TestClient admin, string path, object body)
    {
        var created = await admin.PostAsync(path, body);
        created.Expect(201);
        return created.At("id").GetGuid();
    }

    private static async Task<Guid> NewFacilityAsync(TestClient admin) =>
        await CreatedAsync(admin, "facilities", FacilityBody(await CreatedAsync(admin, "areas", AreaBody())));

    private static async Task<JsonElement> RowAsync(TestClient client, string path, Guid id) =>
        (await client.GetAsync(path)).Json.EnumerateArray().Single(row => row.At("id").GetGuid() == id);

    private Task<List<(string Action, string? Summary)>> AuditAsync(TestClient actor) => App.DbAsync(async db =>
        (await db.AuditEntries.Where(row => row.ActorId == actor.UserId).OrderBy(row => row.At).ThenBy(row => row.Id).ToListAsync())
            .Select(row => (row.Action, row.Summary)).ToList());

    [Fact]
    public async Task A_new_pitch_is_on_sale_at_once()
    {
        var (admin, guest) = (await App.StaffAsync(), await App.GuestAsync());

        var area = await admin.PostAsync("areas", AreaBody("Zaytoun"));
        area.Expect(201);
        var facility = await admin.PostAsync("facilities", FacilityBody(area.At("id").GetGuid(), "Zaytoun Sports Hall"));
        facility.Expect(201);
        var pitch = await admin.PostAsync("pitches", PitchBody(facility.At("id").GetGuid(), "Zaytoun Padel"));
        pitch.Expect(201);

        Assert.Equal(("zaytoun", "zaytoun-sports-hall", "zaytoun-padel"), (area.Text("slug"), facility.Text("slug"), pitch.Text("slug")));
        Assert.Equal((area.Text("id"), "Asia/Riyadh"), (facility.Text("area.id"), facility.Text("timeZone")));
        Assert.Equal(["parking", "lights", "wifi"], facility.At("amenities").EnumerateArray().Select(item => item.GetString()));
        Assert.Equal(("نادي المرسى", "Zaytoun Padel", "A wide pitch.\nFloodlit."), (pitch.Text("name.ar"), pitch.Text("name.en"), pitch.Text("description.en")));
        Assert.Equal((60L, 3L, 14L, 14L, 0L), (pitch.Number("slotMinutes"), pitch.Number("maxSlots"), pitch.Number("players"), pitch.Number("bookAheadDays"), pitch.Number("version")));
        Assert.Equal((OffPeakTotal, PeakTotal, true), (pitch.Number("offPeak.totalMinor"), pitch.Number("peak.totalMinor"), pitch.At("active").GetBoolean()));
        Assert.Equal(Enumerable.Range(0, 7), pitch.At("openingHours").EnumerateArray().Select(day => day.At("weekday").GetInt32()));

        // The customers' list, its filter, the page, and a booking.
        var id = pitch.At("id").GetGuid();
        var listed = await guest.GetAsync($"pitches?areaId={area.Text("id")}");
        Assert.Equal(id, Assert.Single(listed.At("items").EnumerateArray().ToList()).At("id").GetGuid());
        Assert.Equal(("جدة", "Jeddah"), (area.Text("city.ar"), area.Text("city.en")));
        Assert.Equal("Jeddah", listed.At("items")[0].At("facility.area.city.en").GetString());
        Assert.Contains(area.Text("id"), (await guest.GetAsync("areas")).Json.EnumerateArray().Select(row => row.At("id").GetString()));
        Assert.Equal(id, (await guest.GetAsync("pitches/zaytoun-padel")).At("id").GetGuid());
        Assert.Equal("confirmed", (await ConfirmAsync(guest, id, Ten, 3)).Status);

        Assert.Equal([("area.create", "zaytoun"), ("facility.create", "zaytoun-sports-hall"), ("pitch.create", "zaytoun-padel")], await AuditAsync(admin));
    }

    [Fact]
    public async Task What_has_the_same_name_gets_a_numbered_address_and_comes_last()
    {
        var admin = await App.StaffAsync();
        var areaId = await CreatedAsync(admin, "areas", AreaBody("Rawda"));
        var facilityId = await CreatedAsync(admin, "facilities", FacilityBody(areaId, "Rawda Sports Park"));
        await CreatedAsync(admin, "pitches", PitchBody(facilityId, "Rawda Tennis Courts"));

        var area = await admin.PostAsync("areas", AreaBody("Rawda"));
        var facility = await admin.PostAsync("facilities", FacilityBody(areaId, "Rawda Sports Park"));
        var pitch = await admin.PostAsync("pitches", PitchBody(facilityId, "Rawda Tennis Courts"));

        Assert.Equal(("rawda-2", "rawda-sports-park-2", "rawda-tennis-courts-2"), (area.Text("slug"), facility.Text("slug"), pitch.Text("slug")));
        foreach (var (path, created) in new[] { ("areas", area), ("facilities", facility), ("pitches", pitch) })
        {
            Assert.Equal(created.Text("id"), (await admin.GetAsync(path)).Json.EnumerateArray().Last().At("id").GetString());
        }
    }

    [Fact]
    public async Task Repeating_a_request_creates_nothing_new()
    {
        var admin = await App.StaffAsync();
        var area = AreaBody("Midan");
        var areaId = await CreatedAsync(admin, "areas", area);
        var facility = FacilityBody(areaId, "Midan Sports Hall");
        var facilityId = await CreatedAsync(admin, "facilities", facility);
        var pitch = PitchBody(facilityId, "Midan Arena");
        var pitchId = await CreatedAsync(admin, "pitches", pitch);

        foreach (var (path, body, id) in new[] { ("areas", area, areaId), ("facilities", facility, facilityId), ("pitches", pitch, pitchId) })
        {
            Assert.Equal(id, await CreatedAsync(admin, path, body));
            body["name"] = Text("اسم آخر", "Another name");
            (await admin.PostAsync(path, body)).ExpectProblem(409, "request_mismatch");
        }

        Assert.Equal(3, (await AuditAsync(admin)).Count);
        Assert.Equal((1, 1, 1), await App.DbAsync(async db => (
            await db.Areas.CountAsync(row => row.Slug.StartsWith("midan")),
            await db.Facilities.CountAsync(row => row.AreaId == areaId),
            await db.Pitches.CountAsync(row => row.FacilityId == facilityId))));
    }

    [Fact]
    public async Task Additions_at_the_same_moment_get_addresses_of_their_own()
    {
        var admin = await App.StaffAsync();
        var facilityId = await NewFacilityAsync(admin);

        var made = await TestApp.RaceAsync(6, _ => admin.PostAsync("pitches", PitchBody(facilityId, "Nakheel Padel")));
        var same = PitchBody(facilityId, "Waterfront Tennis");
        var repeated = await TestApp.RaceAsync(6, _ => admin.PostAsync("pitches", same));

        Assert.All(made.Concat(repeated), response => response.Expect(201));
        Assert.Equal(["nakheel-padel", "nakheel-padel-2", "nakheel-padel-3", "nakheel-padel-4", "nakheel-padel-5", "nakheel-padel-6"],
            made.Select(response => response.Text("slug")).Order(StringComparer.Ordinal));
        Assert.Single(repeated.Select(response => response.Text("id")).Distinct());
    }

    [Fact]
    public async Task Names_and_places_change_and_addresses_stay()
    {
        var admin = await App.StaffAsync();
        var (first, second) = (await CreatedAsync(admin, "areas", AreaBody("City Centre")), await CreatedAsync(admin, "areas", AreaBody("Rawda District")));
        var facilityId = await CreatedAsync(admin, "facilities", FacilityBody(first, "City Centre Rooftop"));

        var area = await admin.PatchAsync($"areas/{first}", new { name = Text("وسط المدينة", " Old Town "), city = Text("الدمام", " Dammam ") });
        var facility = await admin.PatchAsync($"facilities/{facilityId}", new { areaId = second, amenities = new[] { "ac", "ac" } });

        area.Expect(200);
        facility.Expect(200);
        Assert.Equal(("city-centre", "Old Town", "Dammam"), (area.Text("slug"), area.Text("name.en"), area.Text("city.en")));
        Assert.Equal(("city-centre-rooftop", "City Centre Rooftop", second.ToString()), (facility.Text("slug"), facility.Text("name.en"), facility.Text("area.id")));
        Assert.Equal("ac", Assert.Single(facility.At("amenities").EnumerateArray().ToList()).GetString());
        Assert.Equal("Waterfront, Jeddah", facility.Text("address.en"));
        Assert.Equal([("area.update", "city-centre: City, Name"), ("facility.update", "city-centre-rooftop: Amenities, AreaId")],
            (await AuditAsync(admin)).Skip(3).Select(row => (row.Action, Sorted(row.Summary!))));

        // The same again is no change.
        (await admin.PatchAsync($"areas/{first}", new { city = Text("الدمام", "Dammam") })).Expect(200);
        (await admin.PatchAsync($"areas/{first}", new { })).Expect(200);
        (await admin.PatchAsync($"facilities/{facilityId}", new { areaId = second, amenities = new[] { "ac" } })).Expect(200);
        Assert.Equal(5, (await AuditAsync(admin)).Count);

        static string Sorted(string summary) =>
            $"{summary.Split(": ")[0]}: {string.Join(", ", summary.Split(": ")[1].Split(", ").Order(StringComparer.Ordinal))}";
    }

    [Fact]
    public async Task Everything_about_a_pitch_can_change()
    {
        var (admin, guest) = (await App.StaffAsync(), await App.GuestAsync());
        var id = await CreatedAsync(admin, "pitches", PitchBody(await NewFacilityAsync(admin), "Rooftop Five"));

        var changed = await admin.PatchAsync($"pitches/{id}", new
        {
            name = Text("سطح وسط المدينة", "City Centre Rooftop"),
            description = Text("وصف جديد", "New description"),
            sport = "basketball",
            surface = "wood",
            indoor = true,
            players = 10,
            slotMinutes = 60,
            maxSlots = 2,
            version = 0,
        });

        changed.Expect(200);
        Assert.Equal(("rooftop-five", "City Centre Rooftop", "وصف جديد"), (changed.Text("slug"), changed.Text("name.en"), changed.Text("description.ar")));
        Assert.Equal(("basketball", "wood", true), (changed.Text("sport"), changed.Text("surface"), changed.At("indoor").GetBoolean()));
        Assert.Equal((10L, 60L, 2L, 1L), (changed.Number("players"), changed.Number("slotMinutes"), changed.Number("maxSlots"), changed.Number("version")));
        Assert.Equal(changed.Body, (await RowAsync(admin, "pitches", id)).GetRawText());
        var page = await guest.GetAsync("pitches/rooftop-five");
        Assert.Equal((2L, "New description"), (page.Number("maxSlots"), page.Text("description.en")));

        // Only the texts: they are stored in columns of their own and count as a change all the same.
        (await admin.PatchAsync($"pitches/{id}", new { name = Text("خماسي السطح", "Rooftop Five"), version = 1 })).Expect(200);
        (await admin.PatchAsync($"pitches/{id}", new { name = Text("خماسي السطح", "Rooftop Five"), sport = "basketball", version = 2 })).Expect(200);
        var log = await AuditAsync(admin);
        Assert.Equal(("pitch.update", "rooftop-five: Name"), log[^1]);
        Assert.Equal(5, log.Count);
        Assert.Equal(2, (await RowAsync(admin, "pitches", id)).At("version").GetInt32());
    }

    [Fact]
    public async Task A_slot_is_an_hour_and_nothing_else()
    {
        var admin = await App.StaffAsync();
        var facility = await NewFacilityAsync(admin);
        var id = await CreatedAsync(admin, "pitches", PitchBody(facility));

        foreach (var slotMinutes in new[] { 0, 30, 45, 59, 90, 120 })
        {
            var body = PitchBody(facility);
            body["slotMinutes"] = slotMinutes;
            (await admin.PostAsync("pitches", body)).ExpectInvalid("slotMinutes", "invalid");
            (await admin.PatchAsync($"pitches/{id}", new { slotMinutes, players = 8, version = 0 })).ExpectInvalid("slotMinutes", "invalid");
        }

        // The answer says which length it has to be, in the language of whoever asks.
        foreach (var (language, words) in new[] { ("ar", "مدة الخانة 60 دقيقة"), ("en", "A slot is 60 minutes long") })
        {
            var refused = await admin.SendAsync(HttpMethod.Patch, $"pitches/{id}", new { slotMinutes = 90, version = 0 }, ("Accept-Language", language));
            Assert.StartsWith(words, Assert.Single(refused.ExpectProblem(400, "validation_failed").Errors!).Message, StringComparison.Ordinal);
        }

        // Nothing of a refused change is kept.
        var row = await RowAsync(admin, "pitches", id);
        Assert.Equal((60L, 14L, 0L), (row.At("slotMinutes").GetInt64(), row.At("players").GetInt64(), row.At("version").GetInt64()));
    }

    // Staff cannot give a pitch another length, so the pitches of the next tests are stored with one.
    [Fact]
    public async Task The_slot_length_waits_for_the_last_booking()
    {
        var pitch = await PitchAsync(slotMinutes: 30);
        var (admin, guest) = (await App.StaffAsync(), await App.GuestAsync());
        async Task<ApiResponse> ChangeAsync(object body) => await admin.PatchAsync($"pitches/{pitch}", body);
        var booked = await ConfirmAsync(guest, pitch, Ten, 2);

        (await ChangeAsync(new { slotMinutes = 60, version = 0 })).ExpectProblem(409, "pitch_has_bookings");
        // Everything else may change.
        (await ChangeAsync(new { priceMinor = 40_000, sport = "football7", maxSlots = 1, version = 0 })).Expect(200);

        // The booking is as it was.
        var kept = await ReadAsync(guest, booked.Id);
        Assert.Equal((booked.StartsAt, booked.EndsAt, 2, 2 * OffPeakTotal, "confirmed"), (kept.StartsAt, kept.EndsAt, kept.Slots, kept.Pricing.TotalMinor, kept.Status));

        // Still so while people are playing, no longer once they are done.
        App.Clock.SetUtcNow(booked.EndsAt.AddMinutes(-1));
        admin = await App.StaffAsync();
        (await ChangeAsync(new { slotMinutes = 60, version = 1 })).ExpectProblem(409, "pitch_has_bookings");
        App.Clock.SetUtcNow(booked.EndsAt);
        (await ChangeAsync(new { slotMinutes = 60, version = 1 })).Expect(200);
        // The same length, sent along with something else, is no change of the length.
        await ConfirmAsync(guest, pitch, Ten.AddDays(1));
        (await ChangeAsync(new { slotMinutes = 60, players = 12, version = 2 })).Expect(200);
    }

    [Fact]
    public async Task A_cancelled_booking_or_a_hold_that_ran_out_does_not_fix_the_slot_length()
    {
        var (first, second) = (await PitchAsync(slotMinutes: 30), await PitchAsync(slotMinutes: 30));
        var (admin, guest) = (await App.StaffAsync(), await App.GuestAsync());
        Task<ApiResponse> ChangeAsync(Guid pitch) => admin.PatchAsync($"pitches/{pitch}", new { slotMinutes = 60, version = 0 });

        var booked = await ConfirmAsync(guest, second, Ten);
        (await ChangeAsync(second)).ExpectProblem(409, "pitch_has_bookings");
        (await CancelAsync(guest, booked.Id)).Expect(200);
        (await ChangeAsync(second)).Expect(200);

        var held = await HoldAsync(guest, first, Ten);
        (await ChangeAsync(first)).ExpectProblem(409, "pitch_has_bookings");
        App.Clock.SetUtcNow(held.HoldExpiresAt!.Value);
        (await ChangeAsync(first)).Expect(200);
    }

    [Fact]
    public async Task A_booking_and_a_new_slot_length_never_both_win()
    {
        var admin = await App.StaffAsync();
        for (var round = 0; round < 6; round++)
        {
            var pitch = await PitchAsync(slotMinutes: 30);
            var guest = await App.GuestAsync();

            // Half past ten is the start of a slot of thirty minutes but not of an hour.
            var answers = await TestApp.RaceAsync(2, index => index == 0
                ? guest.PostAsync("pitch-bookings", HoldBody(pitch, Ten.AddMinutes(30)))
                : admin.PatchAsync($"pitches/{pitch}", new { slotMinutes = 60, version = 0 }));

            Assert.True((answers[0].Status, answers[1].Status) is (201, 409) or (422, 200), $"{answers[0].Body} {answers[1].Body}");
        }
    }

    [Fact]
    public async Task The_desk_reads_and_admins_write()
    {
        var (admin, desk, guest) = (await App.StaffAsync(), await App.StaffAsync(StaffRoles.Staff), await App.GuestAsync());
        var facilityId = await NewFacilityAsync(admin);
        var areaId = (await RowAsync(admin, "facilities", facilityId)).At("area.id").GetGuid();
        var pitchId = await CreatedAsync(admin, "pitches", PitchBody(facilityId));
        (HttpMethod Method, string Path, object Body)[] writes =
        [
            (HttpMethod.Post, "areas", AreaBody()),
            (HttpMethod.Patch, $"areas/{areaId}", new { name = Text("أ", "A") }),
            (HttpMethod.Post, "facilities", FacilityBody(areaId)),
            (HttpMethod.Patch, $"facilities/{facilityId}", new { name = Text("أ", "A") }),
            (HttpMethod.Post, "pitches", PitchBody(facilityId)),
            (HttpMethod.Patch, $"pitches/{pitchId}", new { name = Text("أ", "A"), version = 0 }),
        ];

        foreach (var (method, path, body) in writes)
        {
            (await desk.SendAsync(method, path, body)).ExpectProblem(403, "forbidden");
            (await guest.SendAsync(method, $"/api/panel/v1/{path}", body)).ExpectProblem(401, "unauthenticated");
        }

        foreach (var path in new[] { "areas", "facilities", "pitches" })
        {
            (await desk.GetAsync(path)).Expect(200);
            (await guest.GetAsync($"/api/panel/v1/{path}")).ExpectProblem(401, "unauthenticated");
        }

        Assert.Empty(await AuditAsync(desk));
        Assert.Equal("Marsa Club", (await RowAsync(admin, "pitches", pitchId)).At("name.en").GetString());
    }

    /// <summary>What is wrong, as the body's field and its value, and the field and code of the answer.</summary>
    public static TheoryData<string, string, string?, string, string> WrongValues => new()
    {
        { "areas", "name", null, "name.ar", "required" },
        { "areas", "name", """{ "ar": "حي" }""", "name.en", "required" },
        { "areas", "name", """{ "ar": " ", "en": "Area" }""", "name.ar", "required" },
        { "areas", "name", """{ "ar": "a\u202Eb", "en": "Area" }""", "name.ar", "invalid" },
        { "areas", "name.en", "81", "name.en", "too_long" },
        { "areas", "city", null, "city.ar", "required" },
        { "areas", "city", """{ "ar": "جدة" }""", "city.en", "required" },
        { "areas", "city.ar", "81", "city.ar", "too_long" },
        { "areas", "requestId", "\"short\"", "requestId", "invalid_request_id" },
        { "facilities", "name", null, "name.en", "required" },
        { "facilities", "name.ar", "121", "name.ar", "too_long" },
        { "facilities", "address", null, "address.ar", "required" },
        { "facilities", "address", """{ "ar": "أ\nب", "en": "A" }""", "address.ar", "invalid" },
        { "facilities", "address.en", "201", "address.en", "too_long" },
        { "facilities", "areaId", null, "areaId", "required" },
        { "facilities", "areaId", "\"0197f000-0000-7000-8000-000000000000\"", "areaId", "invalid" },
        { "facilities", "amenities", """["parking", "pool"]""", "amenities", "invalid" },
        { "facilities", "requestId", null, "requestId", "invalid_request_id" },
        { "pitches", "facilityId", null, "facilityId", "required" },
        { "pitches", "facilityId", "\"0197f000-0000-7000-8000-000000000000\"", "facilityId", "invalid" },
        { "pitches", "name", null, "name.ar", "required" },
        { "pitches", "name.en", "121", "name.en", "too_long" },
        { "pitches", "description", null, "description.en", "required" },
        { "pitches", "description.ar", "601", "description.ar", "too_long" },
        { "pitches", "description", """{ "ar": "أ\tب", "en": "A" }""", "description.ar", "invalid" },
        { "pitches", "sport", null, "sport", "required" },
        { "pitches", "sport", "\"cricket\"", "sport", "invalid" },
        { "pitches", "surface", null, "surface", "required" },
        { "pitches", "surface", "\"ice\"", "surface", "invalid" },
        { "pitches", "indoor", null, "indoor", "required" },
        { "pitches", "players", null, "players", "required" },
        { "pitches", "players", "1", "players", "out_of_range" },
        { "pitches", "players", "51", "players", "out_of_range" },
        { "pitches", "priceMinor", null, "priceMinor", "required" },
        { "pitches", "priceMinor", "0", "priceMinor", "out_of_range" },
        { "pitches", "priceMinor", "10000001", "priceMinor", "out_of_range" },
        { "pitches", "peakPriceMinor", null, "peakPriceMinor", "required" },
        { "pitches", "peakPriceMinor", "-5", "peakPriceMinor", "out_of_range" },
        { "pitches", "slotMinutes", null, "slotMinutes", "required" },
        { "pitches", "slotMinutes", "90", "slotMinutes", "invalid" },
        { "pitches", "maxSlots", null, "maxSlots", "required" },
        { "pitches", "maxSlots", "0", "maxSlots", "out_of_range" },
        { "pitches", "maxSlots", "7", "maxSlots", "out_of_range" },
        { "pitches", "openingHours", null, "openingHours", "required" },
        { "pitches", "openingHours", "[]", "openingHours", "required" },
        { "pitches", "openingHours", """[{ "weekday": 7, "opens": "08:00", "closes": "20:00" }]""", "openingHours", "invalid_weekday" },
        { "pitches", "openingHours", """[{ "weekday": 1, "opens": "8:00", "closes": "20:00" }]""", "openingHours", "invalid_time" },
        { "pitches", "peakRules", """[{ "weekdays": [], "from": "17:00", "to": "24:00" }]""", "peakRules", "invalid_weekday" },
        { "pitches", "requestId", null, "requestId", "invalid_request_id" },
    };

    [Theory]
    [MemberData(nameof(WrongValues))]
    public async Task Every_field_is_checked(string path, string field, string? value, string wrong, string code)
    {
        var admin = await App.StaffAsync();
        var body = path switch
        {
            "areas" => AreaBody(),
            "facilities" => FacilityBody(await CreatedAsync(admin, "areas", AreaBody())),
            _ => PitchBody(await NewFacilityAsync(admin)),
        };
        Spoil(body, field, value);

        (await admin.PostAsync(path, body)).ExpectInvalid(wrong, code);

        // The same value is refused in a change. There, leaving a field out is fine.
        if (value is null || field is "requestId" or "facilityId" || (field, value) is ("openingHours", "[]"))
        {
            return;
        }

        var id = path switch
        {
            "areas" => await CreatedAsync(admin, path, AreaBody()),
            "facilities" => await NewFacilityAsync(admin),
            _ => await CreatedAsync(admin, path, PitchBody(await NewFacilityAsync(admin))),
        };
        var change = new Dictionary<string, object?> { ["name"] = Text("اسم", "Name"), ["address"] = Text("عنوان", "Address"), ["city"] = Text("مدينة", "City"), ["version"] = 0 };
        Spoil(change, field, value);
        (await admin.PatchAsync($"{path}/{id}", change)).ExpectInvalid(wrong, code);
    }

    /// <summary>Puts a JSON value into a field, or a text of so many letters into one language of it (<c>name.en</c>).</summary>
    private static void Spoil(Dictionary<string, object?> body, string field, string? value)
    {
        if (field.Split('.') is [var name, var language])
        {
            var text = new string('x', int.Parse(value!, System.Globalization.CultureInfo.InvariantCulture));
            body[name] = new Dictionary<string, string> { ["ar"] = "نص", ["en"] = "Text", [language] = text };
        }
        else
        {
            body[field] = value is null ? null : JsonDocument.Parse(value).RootElement;
        }
    }

    [Fact]
    public async Task The_longest_texts_and_the_outer_limits_fit()
    {
        var admin = await App.StaffAsync();
        static object Long(int length) => Text(new string('ن', length), new string('x', length));
        var area = AreaBody();
        area["name"] = Long(80);
        var facility = FacilityBody(await CreatedAsync(admin, "areas", area));
        (facility["name"], facility["address"], facility["amenities"]) = (Long(120), Long(200), null);
        var pitch = PitchBody(await CreatedAsync(admin, "facilities", facility));
        (pitch["name"], pitch["description"], pitch["priceMinor"], pitch["players"], pitch["maxSlots"], pitch["peakRules"]) =
            (Long(120), Long(600), 10_000_000, 50, 6, null);

        var created = await admin.PostAsync("pitches", pitch);

        created.Expect(201);
        Assert.Equal((64, 0, 0), (created.Text("slug")!.Length, created.At("peakRules").GetArrayLength(), created.At("facility.amenities").GetArrayLength()));
    }

    [Fact]
    public async Task What_does_not_exist_cannot_change()
    {
        var admin = await App.StaffAsync();
        var facilityId = await NewFacilityAsync(admin);

        (await admin.PatchAsync($"areas/{Guid.NewGuid()}", new { name = Text("أ", "A") })).ExpectProblem(404, "not_found");
        (await admin.PatchAsync($"facilities/{Guid.NewGuid()}", new { })).ExpectProblem(404, "not_found");
        (await admin.PatchAsync($"facilities/{facilityId}", new { areaId = Guid.NewGuid() })).ExpectInvalid("areaId", "invalid");
    }
}
