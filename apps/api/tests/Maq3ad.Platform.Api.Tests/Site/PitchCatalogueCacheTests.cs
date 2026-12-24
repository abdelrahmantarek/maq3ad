using Maq3ad.Platform.Api.Tests.Harness;
using Maq3ad.Platform.Api.Tests.Pitches;

namespace Maq3ad.Platform.Api.Tests.Site;

/// <summary>What staff add to the catalogue or change in it reaches the customers' prerendered pages.</summary>
public sealed class PitchCatalogueCacheTests(SiteCacheApp app) : PitchTest(app), IClassFixture<SiteCacheApp>
{
    private const string Pitches = """{"tags":["pitches"]}""";

    private static object Text(string ar, string en) => new { ar, en };

    [Fact]
    public async Task Every_write_to_the_catalogue_clears_the_pitches_once()
    {
        var admin = await app.StaffAsync();
        await app.SentAsync();
        async Task<string> WriteAsync(HttpMethod method, string path, object body, int status)
        {
            var response = await admin.SendAsync(method, path, body);
            response.Expect(status);
            Assert.Equal([Pitches], await app.SentAsync());
            return response.Text("id")!;
        }

        var areaId = await WriteAsync(HttpMethod.Post, "areas", new { name = Text("حي النخيل", "Nakheel"), city = Text("الرياض", "Riyadh"), requestId = Id() }, 201);
        await WriteAsync(HttpMethod.Patch, $"areas/{areaId}", new { name = Text("النخيل", "Nakheel") }, 200);
        var place = new { name = Text("مجمع النخيل الرياضي", "Nakheel Sports Park"), address = Text("حي النخيل، الرياض", "Nakheel, Riyadh"), areaId, requestId = Id() };
        var facilityId = await WriteAsync(HttpMethod.Post, "facilities", place, 201);
        await WriteAsync(HttpMethod.Patch, $"facilities/{facilityId}", new { amenities = new[] { "lights" } }, 200);
        var pitch = new
        {
            facilityId,
            name = Text("بادل النخيل", "Nakheel Padel"),
            description = Text("وصف", "Description"),
            sport = "padel",
            surface = "turf",
            indoor = false,
            players = 4,
            priceMinor = 32_000,
            peakPriceMinor = 46_000,
            slotMinutes = 60,
            maxSlots = 4,
            openingHours = new[] { new { weekday = 1, opens = "10:00", closes = "20:00" } },
            requestId = Id(),
        };
        var pitchId = await WriteAsync(HttpMethod.Post, "pitches", pitch, 201);
        await WriteAsync(HttpMethod.Patch, $"pitches/{pitchId}", new { name = Text("بادل النخيل ٢", "Nakheel Padel"), version = 0 }, 200);

        // Repeated, refused or the same as before: nothing is out of date.
        (await admin.PostAsync("facilities", place)).Expect(201);
        (await admin.PostAsync("pitches", pitch)).Expect(201);
        (await admin.PostAsync("pitches", new { })).Expect(400);
        (await admin.PatchAsync($"areas/{areaId}", new { name = Text("النخيل", "Nakheel") })).Expect(200);
        (await admin.PatchAsync($"facilities/{facilityId}", new { amenities = new[] { "pool" } })).Expect(400);
        Assert.Empty(await app.SentAsync());
    }
}
