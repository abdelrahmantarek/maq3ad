using System.Text.Json.Nodes;
using Maq3ad.Platform.Api.Matches;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Tests.Matches;

/// <summary>Every rule of the contract refuses what breaks it, names the field and stores nothing.</summary>
public sealed class StadiumRulesTests(StadiumRulesTests.OneAdmin app) : IClassFixture<StadiumRulesTests.OneAdmin>
{
    /// <summary>The stadiums that come with the application, each with one layout.</summary>
    private const int Shipped = 3;

    private const string Text81 = "\"aaaaaaaaaabbbbbbbbbbaaaaaaaaaabbbbbbbbbbaaaaaaaaaabbbbbbbbbbaaaaaaaaaabbbbbbbbbbc\"";
    private const string Category = """{ "id": 1, "name": { "ar": "فئة", "en": "Category" }, "color": "#000000" }""";

    [Theory]
    [InlineData("requestId", null, "requestId", "invalid_request_id")]
    [InlineData("name", null, "name", "required")]
    [InlineData("name.ar", "\" \"", "name.ar", "required")]
    [InlineData("name.en", Text81, "name.en", "too_long")]
    [InlineData("name.en", "\"Coral\\nPark\"", "name.en", "invalid")]
    [InlineData("city", null, "city", "required")]
    [InlineData("city.en", null, "city.en", "required")]
    [InlineData("city.ar", Text81, "city.ar", "too_long")]
    [InlineData("categories", null, "categories", "required")]
    [InlineData("categories", "[]", "categories", "required")]
    [InlineData("categories", $"[{Category},{Category},{Category},{Category},{Category},{Category},{Category},{Category},{Category}]", "categories", "out_of_range")]
    [InlineData("categories[0]", "null", "categories[0].id", "required")]
    [InlineData("categories[0].id", null, "categories[0].id", "required")]
    [InlineData("categories[0].id", "0", "categories[0].id", "out_of_range")]
    [InlineData("categories[0].id", "256", "categories[0].id", "out_of_range")]
    [InlineData("categories[1].id", "1", "categories[1].id", "duplicate")]
    [InlineData("categories[0].name", null, "categories[0].name", "required")]
    [InlineData("categories[0].name.ar", "\"\"", "categories[0].name.ar", "required")]
    [InlineData("categories[0].name.en", Text81, "categories[0].name.en", "too_long")]
    [InlineData("categories[0].color", null, "categories[0].color", "required")]
    [InlineData("categories[0].color", "\"red\"", "categories[0].color", "invalid")]
    [InlineData("categories[0].color", "\"#12345\"", "categories[0].color", "invalid")]
    [InlineData("categories[0].color", "\"#123456\\n\"", "categories[0].color", "invalid")]
    [InlineData("categories[2]", """{ "id": 3, "name": { "ar": "فئة", "en": "Spare" }, "color": "#000000" }""", "categories[2]", "does_not_fit")]
    [InlineData("design", null, "design", "required")]
    [InlineData("design", "null", "design", "required")]
    [InlineData("design", "\"rectangle\"", "design", "invalid")]
    [InlineData("design", "[1]", "design", "invalid")]
    [InlineData("design", """{ "note": "\u0000" }""", "design", "invalid")]
    [InlineData("design", """{ "gap": 1e999 }""", "design", "invalid")]
    [InlineData("shape", null, "shape", "required")]
    [InlineData("shape.kind", null, "shape.kind", "required")]
    [InlineData("shape.kind", "\"bowl\"", "shape.kind", "invalid")]
    [InlineData("shape.seatWidth", null, "shape.seatWidth", "required")]
    [InlineData("shape.seatWidth", "0.44", "shape.seatWidth", "out_of_range")]
    [InlineData("shape.seatWidth", "0.71", "shape.seatWidth", "out_of_range")]
    [InlineData("shape.aisle", "0.89", "shape.aisle", "out_of_range")]
    [InlineData("shape.aisle", "2.51", "shape.aisle", "out_of_range")]
    [InlineData("shape.tiers", "[]", "shape.tiers", "required")]
    [InlineData("shape.tiers", "[null,null,null,null,null]", "shape.tiers", "out_of_range")]
    [InlineData("shape.tiers[0]", "null", "shape.tiers[0]", "required")]
    [InlineData("shape.tiers[0].id", "2", "shape.tiers[0].id", "invalid")]
    [InlineData("shape.tiers[1].id", "1", "shape.tiers[1].id", "invalid")]
    [InlineData("shape.tiers[0].rows", null, "shape.tiers[0].rows", "required")]
    [InlineData("shape.tiers[0].rows", "2", "shape.tiers[0].rows", "out_of_range")]
    [InlineData("shape.tiers[0].rows", "41", "shape.tiers[0].rows", "out_of_range")]
    [InlineData("shape.tiers[0].rowDepth", "0.69", "shape.tiers[0].rowDepth", "out_of_range")]
    [InlineData("shape.tiers[0].rowDepth", "1.21", "shape.tiers[0].rowDepth", "out_of_range")]
    [InlineData("shape.tiers[0].rowRise", "0.19", "shape.tiers[0].rowRise", "out_of_range")]
    [InlineData("shape.tiers[0].rowRise", "0.81", "shape.tiers[0].rowRise", "out_of_range")]
    [InlineData("shape.tiers[0].innerOffset", "-0.1", "shape.tiers[0].innerOffset", "out_of_range")]
    [InlineData("shape.tiers[0].innerOffset", "1e999", "shape.tiers[0].innerOffset", "out_of_range")]
    [InlineData("shape.tiers[0].baseY", "-0.1", "shape.tiers[0].baseY", "out_of_range")]
    [InlineData("shape.tiers[1].baseY", "60.1", "shape.tiers[1].baseY", "out_of_range")]
    [InlineData("shape.tiers[1].innerOffset", "3.1", "shape.tiers[1].innerOffset", "does_not_fit")]
    [InlineData("shape.tiers[1].baseY", "2.5", "shape.tiers[1].baseY", "does_not_fit")]
    [InlineData("shape.stands", "[]", "shape.stands", "required")]
    [InlineData("shape.stands[0].id", "\"ring\"", "shape.stands", "invalid")]
    [InlineData("shape.stands[8]", "null", "shape.stands", "out_of_range")]
    [InlineData("shape.stands[0]", "null", "shape.stands[0]", "required")]
    [InlineData("shape.stands[0].id", null, "shape.stands[0].id", "required")]
    [InlineData("shape.stands[0].id", "\"north\"", "shape.stands[0].id", "invalid")]
    [InlineData("shape.stands[1].id", "\"e\"", "shape.stands[1].id", "duplicate")]
    [InlineData("shape.stands[1].id", "\"w\"", "shape.stands[2].id", "invalid")]
    [InlineData("shape.stands[0].blocks", null, "shape.stands[0].blocks", "required")]
    [InlineData("shape.stands[0].blocks", "[2]", "shape.stands[0].blocks", "does_not_fit")]
    [InlineData("shape.stands[0].blocks[0]", "-1", "shape.stands[0].blocks", "out_of_range")]
    [InlineData("shape.stands[0].blocks[0]", "100", "shape.stands[0].blocks", "out_of_range")]
    [InlineData("shape.stands[0].edge", null, "shape.stands[0].edge", "required")]
    [InlineData("shape.stands[0].edge.type", null, "shape.stands[0].edge.type", "required")]
    [InlineData("shape.stands[0].edge.type", "\"arc\"", "shape.stands[0].edge.type", "invalid")]
    [InlineData("shape.stands[1].edge.type", "\"line\"", "shape.stands[1].edge.type", "invalid")]
    [InlineData("shape.stands[0].edge.nx", "-1", "shape.stands[0].edge.nx", "invalid")]
    [InlineData("shape.stands[0].edge.nz", "1", "shape.stands[0].edge.nz", "invalid")]
    [InlineData("shape.stands[0].edge.length", "7.9", "shape.stands[0].edge.length", "out_of_range")]
    [InlineData("shape.stands[0].edge.length", "200.1", "shape.stands[0].edge.length", "out_of_range")]
    [InlineData("shape.stands[0].edge.x", "200.1", "shape.stands[0].edge.x", "out_of_range")]
    [InlineData("shape.stands[0].edge.z", "-200.1", "shape.stands[0].edge.z", "out_of_range")]
    [InlineData("shape.stands[0].edge.x", "54.4", "shape.stands[0].edge", "does_not_fit")]
    [InlineData("shape.stands[2].edge.z", "35.9", "shape.stands[2].edge", "does_not_fit")]
    [InlineData("shape.stands[4].edge.x", "60.5", "shape.stands[4].edge", "does_not_fit")]
    [InlineData("shape.stands[1].edge.a", "4.9", "shape.stands[1].edge.a", "out_of_range")]
    [InlineData("shape.stands[1].edge.b", "200.1", "shape.stands[1].edge.b", "out_of_range")]
    [InlineData("shape.stands[1].edge.cx", "201", "shape.stands[1].edge.cx", "out_of_range")]
    [InlineData("shape.stands[1].edge.cz", null, "shape.stands[1].edge.cz", "required")]
    [InlineData("shape.stands[1].edge.span", "null", "shape.stands[1].edge.span", "invalid")]
    [InlineData("shape.stands[1].edge.span", "[1]", "shape.stands[1].edge.span", "invalid")]
    [InlineData("shape.stands[1].edge.span", "[1, 1]", "shape.stands[1].edge.span", "invalid")]
    [InlineData("shape.stands[1].edge.span", "[0, 6.3]", "shape.stands[1].edge.span", "invalid")]
    [InlineData("shape.stands[1].edge.span", "[12, 13]", "shape.stands[1].edge.span", "invalid")]
    [InlineData("shape.stands[1].edge.cx", "30", "shape.stands[1].edge", "does_not_fit")]
    [InlineData("blocks", null, "blocks", "required")]
    [InlineData("blocks", "[]", "blocks", "required")]
    [InlineData("blocks[0]", null, "blocks", "does_not_fit")]
    [InlineData("blocks[0]", "null", "blocks[0]", "required")]
    [InlineData("shape.stands[1].blocks[0]", "2", "blocks", "does_not_fit")]
    [InlineData("blocks[3].tier", "2", "blocks[3].tier", "does_not_fit")]
    [InlineData("blocks[3].stand", "\"e\"", "blocks[3].stand", "does_not_fit")]
    [InlineData("blocks[3].label", "\"105\"", "blocks[3].label", "does_not_fit")]
    [InlineData("blocks[3].tier", null, "blocks[3].tier", "required")]
    [InlineData("blocks[3].stand", null, "blocks[3].stand", "required")]
    [InlineData("blocks[3].label", null, "blocks[3].label", "required")]
    [InlineData("blocks[3].category", null, "blocks[3].category", "required")]
    [InlineData("blocks[3].category", "3", "blocks[3].category", "invalid")]
    [InlineData("blocks[3].category", "-1", "blocks[3].category", "invalid")]
    [InlineData("blocks[3]", """{ "stand": "s", "tier": 1, "label": "104", "category": 0, "away": true, "rows": [59, 59, 59, 59] }""", "blocks[3].away", "invalid")]
    [InlineData("blocks[3].rows", null, "blocks[3].rows", "required")]
    [InlineData("blocks[3].rows[0]", null, "blocks[3].rows", "does_not_fit")]
    [InlineData("blocks[3].rows[0]", "3", "blocks[3].rows", "out_of_range")]
    [InlineData("blocks[3].rows[0]", "61", "blocks[3].rows", "out_of_range")]
    [InlineData("blocks[3].rows[0]", "58", "blocks[3].rows", "does_not_fit")]
    [InlineData("blocks[3].rows[0]", "60", "blocks[3].rows", "does_not_fit")]
    [InlineData("blocks[2].rows[0]", "45", "blocks[2].rows", "does_not_fit")]
    public async Task What_breaks_a_rule_is_refused_by_the_name_of_its_field(string path, string? json, string field, string code)
    {
        var request = TestDrafts.New(TestDrafts.Rectangle()).With(path, json);

        (await app.Admin.PostAsync("stadiums", request)).ExpectInvalid(field, code);

        Assert.Equal(Shipped, await app.DbAsync(db => db.Stadiums.CountAsync()));
        Assert.Equal(Shipped, await app.DbAsync(db => db.StadiumLayoutVersions.CountAsync()));
    }

    [Theory]
    [InlineData("shape.stands[0].id", "7")]
    [InlineData("blocks[3].rows[1]", "\"59\"")]
    [InlineData("blocks[3].rows[1]", "58.5")]
    [InlineData("shape.seatWidth", "\"0.5\"")]
    [InlineData("shape.stands[1].edge.span[0]", "null")]
    public async Task A_value_of_the_wrong_kind_is_invalid_where_it_is(string path, string json) =>
        (await app.Admin.PostAsync("stadiums", TestDrafts.New(TestDrafts.Rectangle()).With(path, json))).ExpectInvalid(path, "invalid");

    [Fact]
    public async Task Closing_everything_leaves_nothing_to_sell()
    {
        var request = TestDrafts.New(TestDrafts.Single());
        foreach (var block in request["blocks"]!.AsArray())
        {
            block!["category"] = 0;
            block.AsObject().Remove("away");
        }

        var refused = await app.Admin.PostAsync("stadiums", request);

        refused.ExpectInvalid("blocks", "required");
        refused.ExpectInvalid("categories[0]", "does_not_fit");
    }

    [Fact]
    public async Task A_stadium_has_limits_even_when_everything_fits()
    {
        // 100 blocks in a tier: the names would run into those of the next.
        var crowded = Ring(rows: 3, blocks: [100]);
        (await app.Admin.PostAsync("stadiums", crowded)).ExpectInvalid("shape.stands[0].blocks", "out_of_range");
        // 250 blocks in all.
        (await app.Admin.PostAsync("stadiums", Ring(rows: 3, blocks: [83, 83, 84]))).ExpectInvalid("blocks", "out_of_range");
        // 80 blocks of 40 rows and 26 to 60 seats, three times.
        (await app.Admin.PostAsync("stadiums", Ring(rows: 40, blocks: [60, 60, 60]))).ExpectInvalid("blocks", "out_of_range");
        (await app.Admin.PostAsync("stadiums", TestDrafts.New(TestDrafts.Single()).With("design", $$"""{ "note": "{{new string('x', 8_192)}}" }""")))
            .ExpectInvalid("design", "too_long");
    }

    [Fact]
    public async Task Everything_that_is_wrong_is_named_at_once()
    {
        var request = TestDrafts.New(TestDrafts.Rectangle()).With("name.en", "\"\"").With("shape.aisle", "9").With("categories[0].color", "\"red\"");

        var problem = (await app.Admin.PostAsync("stadiums", request)).ExpectProblem(400, "validation_failed");

        Assert.Equal(["categories[0].color", "name.en", "shape.aisle"], problem.Errors!.Select(error => error.Field).Order(StringComparer.Ordinal));
        (await app.Admin.PostAsync("stadiums", new { })).ExpectInvalid("shape", "required");
    }

    /// <summary>A ring around the pitch, with one seat more in a row than the server finds at most.</summary>
    [Theory]
    [InlineData(-3, 201)]
    [InlineData(0, 201)]
    [InlineData(1, 201)]
    [InlineData(2, 400)]
    public async Task A_curved_row_may_differ_by_the_seat_that_browsers_round_differently(int difference, int status)
    {
        await using var own = new OneAdmin();
        await ((IAsyncLifetime)own).InitializeAsync();
        var request = Ring(rows: 3, blocks: [40], difference);

        var answer = await own.Admin.PostAsync("stadiums", request);

        answer.Expect(status);
        if (status == 400)
        {
            answer.ExpectInvalid("blocks[0].rows", "does_not_fit");
        }
    }

    [Theory]
    [InlineData("Coral Park", "coral-park")]
    [InlineData("  L'Étoile d’Or -- № 5 ", "letoile-dor-5")]
    [InlineData("Taken", "taken-2")]
    [InlineData("استاد", "stadium")]
    [InlineData("A very long name that goes on and on and on until nobody remembers it", "a-very-long-name-that-goes-on-and-on-and-on-until-nobody")]
    public void The_address_comes_from_the_English_name(string name, string slug) =>
        Assert.Equal(slug, StadiumRules.Slug(name, new HashSet<string> { "taken" }));

    /// <summary>A full ring whose blocks hold as many seats as fit, plus a difference in every row.</summary>
    private static JsonObject Ring(int rows, int[] blocks, int difference = 0)
    {
        const double Radius = 70;
        var draft = TestDrafts.Single();
        var tiers = new JsonArray();
        var list = new JsonArray();
        for (var i = 0; i < blocks.Length; i++)
        {
            var offset = i * rows * 0.8;
            tiers.Add(new JsonObject
            {
                ["id"] = i + 1, ["rows"] = rows, ["innerOffset"] = offset, ["baseY"] = i * rows * 0.4, ["rowDepth"] = 0.8, ["rowRise"] = 0.4,
            });
            var seats = Enumerable.Range(0, rows).Select(row =>
                (int)Math.Floor(((Math.Tau * (Radius + offset + ((row + 0.5) * 0.8)) / blocks[i]) - 1.2) / 0.5) + difference).ToList();
            for (var n = 1; n <= blocks[i]; n++)
            {
                list.Add(new JsonObject
                {
                    ["stand"] = "ring", ["tier"] = i + 1, ["label"] = $"{((i + 1) * 100) + n}", ["category"] = (n % 2) + 1,
                    ["rows"] = new JsonArray([.. seats.Select(count => (JsonNode)count)]),
                });
            }
        }

        draft["shape"]!["tiers"] = tiers;
        draft["shape"]!["stands"] = new JsonArray(new JsonObject
        {
            ["id"] = "ring",
            ["edge"] = new JsonObject { ["type"] = "arc", ["cx"] = 0, ["cz"] = 0, ["a"] = Radius, ["b"] = Radius, ["span"] = null },
            ["blocks"] = new JsonArray([.. blocks.Select(count => (JsonNode)count)]),
        });
        draft["blocks"] = list;
        return TestDrafts.New(draft);
    }

    public sealed class OneAdmin : Ticketing.TicketingApp, IAsyncLifetime
    {
        public TestClient Admin { get; private set; } = null!;

        async Task IAsyncLifetime.InitializeAsync()
        {
            await InitializeSeasonAsync();
            Admin = await StaffAsync();
        }
    }
}
