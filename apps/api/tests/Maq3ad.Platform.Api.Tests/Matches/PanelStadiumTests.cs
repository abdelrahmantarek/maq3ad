using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Matches;
using Maq3ad.Platform.Api.Tests.Harness;
using Maq3ad.Platform.Api.Tests.Ticketing;
using Maq3ad.Platform.Api.Ticketing;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Tests.Matches;

/// <summary>Staff make stadiums and change their layouts; matches stay on the layout they were planned with.</summary>
public sealed class PanelStadiumTests(TicketingApp app) : IClassFixture<TicketingApp>
{
    private static int kickoffs;

    [Fact]
    public async Task A_new_stadium_is_stored_as_the_contract_writes_it()
    {
        var admin = await app.StaffAsync();

        var created = (await admin.PostAsync("stadiums", TestDrafts.New(TestDrafts.Single(), "Amber Yard"))).Read<StadiumView>(201);

        Assert.Equal(("amber-yard", "Amber Yard", "Alexandria", "Africa/Cairo"), (created.Slug, created.Name.En, created.City.En, created.TimeZone));
        Assert.Equal((102, 102, true, 0, 1), (created.SeatCount, created.SellableSeats, created.Active, created.UpcomingMatches, created.Version));
        Assert.Equal([(1, "Main", "#f5c542", 51), (2, "Family", "#38bdf8", 51)], created.Categories.Select(row => (row.Id, row.Name.En, row.Color, row.Seats)));
        Assert.Equal("single", created.Design!.Value.GetProperty("template").GetString());
        var version = Assert.Single(created.Versions);
        Assert.Equal((created.LayoutVersion, 102, 0), (version.LayoutVersion, version.SeatCount, version.UpcomingMatches));
        Assert.Equal(await app.DbAsync(db => db.Users.Where(user => user.Id == admin.UserId).Select(user => user.Name).SingleAsync()), version.CreatedBy);
        Assert.Matches("^2u-[0-9a-f]{16}$", created.LayoutVersion);

        const string Expected = """
            {"format":2,"key":"amber-yard","version":"VERSION","seatCount":102,"shape":{"kind":"stands","seatWidth":0.5,"aisle":1.2,
            "tiers":[{"id":1,"rows":3,"innerOffset":0,"baseY":1.2,"rowDepth":0.85,"rowRise":0.4}],
            "stands":[{"id":"n","edge":{"type":"line","x":0,"z":-42,"nx":0,"nz":-1,"length":20},"blocks":[2]}]},
            "blocks":[{"index":0,"label":"101","tier":1,"stand":"n","category":1,"seatStart":0,"seatCount":51,"rows":[[1,0,17],[2,17,17],[3,34,17]]},
            {"index":1,"label":"102","tier":1,"stand":"n","category":2,"away":true,"seatStart":51,"seatCount":51,"rows":[[1,51,17],[2,68,17],[3,85,17]]}]}
            """;
        var document = Expected.ReplaceLineEndings("").Replace("VERSION", created.LayoutVersion);
        var stored = await app.DbAsync(db => db.StadiumLayoutDocuments.Where(row => row.Key == "amber-yard").Select(row => row.Document).SingleAsync());
        Assert.Equal(document, Encoding.UTF8.GetString(stored));
        Assert.Equal(document, created.Layout.GetRawText());
        // Customers get the same bytes, and so do staff who look at one version.
        Assert.Equal(stored, (await app.Visitor().GetAsync($"stadiums/amber-yard/layout?v={created.LayoutVersion}")).Bytes);
        var preview = await admin.GetAsync($"stadiums/{created.Id}/layouts/{created.LayoutVersion}");
        Assert.Equal(stored, preview.Bytes);
        Assert.True(preview.Message.Headers.CacheControl!.NoStore);
        // The version is the content: the first half of a hash over the document without it.
        var hash = System.Security.Cryptography.SHA256.HashData(Encoding.UTF8.GetBytes(document.Replace($"\"version\":\"{created.LayoutVersion}\",", "")));
        Assert.Equal($"2u-{Convert.ToHexStringLower(hash)[..16]}", created.LayoutVersion);
    }

    /// <summary>
    /// The generator of the panel and the server have to agree. <c>packages/seatmap</c> writes what it would send
    /// for each of its templates, and the document it expects in return.
    /// </summary>
    [Theory]
    [InlineData("rectangle-open")]
    [InlineData("rectangle-closed")]
    [InlineData("oval")]
    [InlineData("round")]
    [InlineData("horseshoe")]
    [InlineData("opposite")]
    [InlineData("single")]
    public async Task What_the_generator_draws_is_accepted_and_numbered_as_it_expects(string template)
    {
        var (draft, expected) = (Read("draft"), Read("layout"));
        var admin = await app.StaffAsync();

        var created = (await admin.PostAsync("stadiums", TestDrafts.New(draft, template))).Read<StadiumView>(201);

        var layout = JsonNode.Parse(created.Layout.GetRawText())!.AsObject();
        // Only the server names a version; the generator puts a placeholder there.
        layout["version"] = expected["version"]!.DeepClone();
        Assert.True(JsonNode.DeepEquals(expected, layout), $"{template}: {layout.ToJsonString()}");
        Assert.True(JsonNode.DeepEquals(draft["design"], JsonNode.Parse(created.Design!.Value.GetRawText())));

        JsonObject Read(string kind) => JsonNode.Parse(
            File.ReadAllBytes(TestLayouts.InSeatmap("tests", "fixtures", "stadiums", $"{template}.{kind}.json")))!.AsObject();
    }

    [Fact]
    public void Every_example_of_the_generator_is_tried()
    {
        var examples = Directory.EnumerateFiles(TestLayouts.InSeatmap("tests", "fixtures", "stadiums"), "*.draft.json")
            .Select(file => Path.GetFileName(file).Replace(".draft.json", ""));
        var tried = typeof(PanelStadiumTests).GetMethod(nameof(What_the_generator_draws_is_accepted_and_numbered_as_it_expects))!
            .GetCustomAttributes(typeof(InlineDataAttribute), false).Cast<InlineDataAttribute>().SelectMany(row => row.GetData(null!)).Select(row => (string)row[0]);

        Assert.Equal(examples.Order(StringComparer.Ordinal), tried.Order(StringComparer.Ordinal));
    }

    [Fact]
    public async Task Curved_stands_closed_blocks_and_tiers_are_numbered_in_one_order()
    {
        var admin = await app.StaffAsync();
        var draft = TestDrafts.Rectangle();
        draft["blocks"]![1]!["category"] = 0;

        var created = (await admin.PostAsync("stadiums", TestDrafts.New(draft, "Basalt Yard"))).Read<StadiumView>(201);

        var layout = StadiumLayout.Parse(Encoding.UTF8.GetBytes(created.Layout.GetRawText()));
        Assert.Equal(24, created.Layout.GetProperty("blocks").GetArrayLength());
        Assert.Equal(["101", "102", "103", "104"], created.Layout.GetProperty("blocks").EnumerateArray().Take(4).Select(block => block.GetProperty("label").GetString()));
        Assert.Equal((created.SeatCount - (4 * 53), created.SeatCount), (created.SellableSeats, layout.SeatCount));
        Assert.Equal(created.SellableSeats, created.Categories.Sum(category => category.Seats));
        Assert.Equal(("210", 3), (layout.Locate(layout.SeatCount - 1).Block, layout.Locate(layout.SeatCount - 1).Row));
    }

    [Fact]
    public async Task Matches_stay_on_their_layout_and_new_ones_get_the_current()
    {
        var admin = await app.StaffAsync();
        var first = await CreateAsync(admin, "Cobalt Yard");
        var old = await PlanAsync(admin, first.Id, 1, 2);
        Assert.Equal(first.LayoutVersion, old.LayoutVersion);
        var order = await app.BuyAsync(await app.GuestAsync(), old.Id, 0, 101);

        var second = (await ChangeAsync(admin, first.Id, OneCategory(), first.Version)).Read<StadiumView>();

        Assert.NotEqual(first.LayoutVersion, second.LayoutVersion);
        Assert.Equal((2, 102, 51, 1), (second.Version, second.SeatCount, second.SellableSeats, second.UpcomingMatches));
        Assert.Equal([(second.LayoutVersion, 0), (first.LayoutVersion, 1)], second.Versions.Select(row => (row.LayoutVersion, row.UpcomingMatches)));
        var match = (await admin.GetAsync($"matches/{old.Id}")).Read<PlannedMatch>();
        Assert.Equal((first.LayoutVersion, 2), (match.LayoutVersion, match.Categories.Count));
        var taken = await app.SeatsAsync(app.Visitor(), old.Id);
        Assert.Equal([0, 101], taken.Taken());
        Assert.Equal("102", order.Seats[1].Block);

        // The category that the stadium no longer has is only refused for new matches.
        (await admin.PostAsync("matches", Match(first.Id, 1, 2))).ExpectInvalid("prices[1].categoryId", "invalid");
        var planned = await PlanAsync(admin, first.Id, 1);
        Assert.Equal(second.LayoutVersion, planned.LayoutVersion);
        Assert.Equal(Enumerable.Range(51, 51), (await app.SeatsAsync(app.Visitor(), planned.Id)).Taken());
        // The table that the previous release reads follows the stadium.
        Assert.Equal([1], await app.DbAsync(db => db.Stadiums.Where(row => row.Id == first.Id).SelectMany(row => row.Categories).Select(row => row.CategoryId).ToListAsync()));
    }

    [Fact]
    public async Task Going_back_to_an_earlier_layout_takes_the_new_names_but_adds_no_version()
    {
        var admin = await app.StaffAsync();
        var first = await CreateAsync(admin, "Dune Yard");
        var old = await PlanAsync(admin, first.Id, 1, 2);
        var second = (await ChangeAsync(admin, first.Id, OneCategory(), 1)).Read<StadiumView>();
        var draft = TestDrafts.Single().With("categories[0].name.en", "\" Grandstand \"").With("categories[1].color", "\"#ABCDEF\"").With("design", "{}");

        var back = (await ChangeAsync(admin, first.Id, draft, 2)).Read<StadiumView>();

        Assert.Equal((first.LayoutVersion, 3, 2), (back.LayoutVersion, back.Version, back.Versions.Count));
        Assert.Equal([(1, "Grandstand", "#f5c542"), (2, "Family", "#abcdef")], back.Categories.Select(row => (row.Id, row.Name.En, row.Color)));
        Assert.Equal("single", back.Design!.Value.GetProperty("template").GetString());
        Assert.Equal(second.Versions.Select(row => row.CreatedAt), back.Versions.Select(row => row.CreatedAt));
        var shown = (await app.Visitor().GetAsync($"matches/{old.Slug}")).Json.GetProperty("categories")[0].GetProperty("name").GetProperty("en").GetString();
        Assert.Equal("Grandstand", shown);

        // What is current already changes nothing, not even the version of the stadium.
        var same = (await ChangeAsync(admin, first.Id, draft, 3)).Read<StadiumView>();
        Assert.Equal(3, same.Version);
        var renamed = (await ChangeAsync(admin, first.Id, draft.With("categories[0].name.en", "\"Main\""), 3)).Read<StadiumView>();
        Assert.Equal((4, first.LayoutVersion), (renamed.Version, renamed.LayoutVersion));
        Assert.Equal(
        [
            $"dune-yard: {first.LayoutVersion}, 102 seats",
            $"dune-yard: {first.LayoutVersion} to {second.LayoutVersion}, 102 seats, 51 closed",
            $"dune-yard: {second.LayoutVersion} to {first.LayoutVersion}, 102 seats",
            $"dune-yard: names and colours of {first.LayoutVersion}, 102 seats",
        ], (await AuditAsync(admin, first.Id)).Select(entry => entry.Summary));
    }

    [Fact]
    public async Task An_inactive_stadium_gets_no_new_matches_and_keeps_those_it_has()
    {
        var admin = await app.StaffAsync();
        var stadium = await CreateAsync(admin, "Ember Yard");
        var planned = await PlanAsync(admin, stadium.Id, 1);

        var stopped = (await admin.PatchAsync($"stadiums/{stadium.Id}", new { active = false, version = 1 })).Read<StadiumView>();

        Assert.Equal((false, 2, 1), (stopped.Active, stopped.Version, stopped.UpcomingMatches));
        (await admin.PostAsync("matches", Match(stadium.Id, 1))).ExpectInvalid("stadiumId", "invalid");
        await app.BuyAsync(await app.GuestAsync(), planned.Id, 3);
        (await admin.PatchAsync($"matches/{planned.Id}", new { version = 1, salesPaused = true })).Expect(200);
        Assert.Contains((await admin.GetAsync("stadiums")).Read<List<PanelStadium>>(), row => row.Id == stadium.Id && !row.Active);
        (await admin.PatchAsync($"stadiums/{stadium.Id}", new { active = true, version = 2 })).Expect(200);
        await PlanAsync(admin, stadium.Id, 1);
    }

    [Fact]
    public async Task Names_change_without_the_address_or_the_layout()
    {
        var admin = await app.StaffAsync();
        var stadium = await CreateAsync(admin, "Flint Yard");
        var path = $"stadiums/{stadium.Id}";

        var changed = (await admin.PatchAsync(path, new { name = new { ar = "ساحة", en = " Flint Arena " }, version = 1 })).Read<StadiumView>();

        Assert.Equal(("flint-yard", "Flint Arena", "Alexandria", 2), (changed.Slug, changed.Name.En, changed.City.En, changed.Version));
        Assert.Equal(stadium.LayoutVersion, changed.LayoutVersion);
        Assert.Equal(2, (await admin.PatchAsync(path, new { name = changed.Name, city = changed.City, active = true, version = 2 })).Read<StadiumView>().Version);
        (await admin.PatchAsync(path, new { city = new { ar = "مدينة", en = "Town" }, version = 1 })).ExpectProblem(409, "version_conflict");
        (await admin.PatchAsync(path, new { city = new { ar = "مدينة", en = "" }, version = 2 })).ExpectInvalid("city.en", "required");
        (await admin.PatchAsync(path, new { name = new { ar = new string('a', 81), en = "Town" }, version = 2 })).ExpectInvalid("name.ar", "too_long");
        (await admin.PatchAsync(path, new { active = false })).ExpectInvalid("version", "required");
        (await admin.PatchAsync($"stadiums/{Guid.NewGuid()}", new { active = false, version = 1 })).ExpectProblem(404, "not_found");
        Assert.Equal([("stadium.create", null), ("stadium.update", "flint-yard: name")],
            (await AuditAsync(admin, stadium.Id)).Select(entry => (entry.Action, entry.Action == "stadium.create" ? null : entry.Summary)));
    }

    [Fact]
    public async Task A_layout_is_changed_from_the_state_that_was_seen()
    {
        var admin = await app.StaffAsync();
        var stadium = await CreateAsync(admin, "Garnet Yard");

        (await ChangeAsync(admin, stadium.Id, OneCategory(), 7)).ExpectProblem(409, "version_conflict");
        (await admin.PutAsync($"stadiums/{stadium.Id}/layout", TestDrafts.Single())).ExpectInvalid("version", "required");
        (await ChangeAsync(admin, stadium.Id, TestDrafts.Single().With("blocks[1].rows[2]", "16"), 1)).ExpectInvalid("blocks[1].rows", "does_not_fit");
        (await ChangeAsync(admin, Guid.NewGuid(), OneCategory(), 1)).ExpectProblem(404, "not_found");
        var answers = await TestApp.RaceAsync(4, index => ChangeAsync(admin, stadium.Id, TestDrafts.Single().With("categories[0].name.en", $"\"Name {index}\""), 1));

        Assert.Equal([200, 409, 409, 409], answers.Select(answer => answer.Status).Order());
        Assert.Equal(1, await app.DbAsync(db => db.StadiumLayoutVersions.CountAsync(row => row.Key == "garnet-yard")));
    }

    [Fact]
    public async Task Sending_a_new_stadium_twice_makes_one()
    {
        var admin = await app.StaffAsync();
        var request = TestDrafts.New(TestDrafts.Single(), "Harbour Yard");

        var answers = await TestApp.RaceAsync(4, _ => admin.PostAsync("stadiums", request));

        Assert.Single(answers.Select(answer => answer.Read<StadiumView>(201).Id).Distinct());
        (await admin.PostAsync("stadiums", request.With("city.en", "\"Elsewhere\""))).ExpectProblem(409, "request_mismatch");
        // Another one of the same name gets an address, a layout and a version of its own.
        var twin = (await admin.PostAsync("stadiums", TestDrafts.New(TestDrafts.Single(), "Harbour Yard"))).Read<StadiumView>(201);
        Assert.Equal("harbour-yard-2", twin.Slug);
        Assert.NotEqual(answers[0].Read<StadiumView>(201).LayoutVersion, twin.LayoutVersion);
        (await admin.GetAsync($"stadiums/{twin.Id}/layouts/{answers[0].Read<StadiumView>(201).LayoutVersion}")).ExpectProblem(404, "not_found");
    }

    [Fact]
    public async Task Staff_look_and_only_admins_change()
    {
        var admin = await app.StaffAsync();
        var stadium = await CreateAsync(admin, "Indigo Yard");
        var staff = await app.StaffAsync(StaffRoles.Staff);

        (await staff.GetAsync("stadiums")).Expect(200);
        (await staff.GetAsync($"stadiums/{stadium.Id}")).Expect(200);
        (await staff.GetAsync($"stadiums/{stadium.Id}/layouts/{stadium.LayoutVersion}")).Expect(200);
        (await staff.PostAsync("stadiums", TestDrafts.New(TestDrafts.Single()))).ExpectProblem(403, "forbidden");
        (await ChangeAsync(staff, stadium.Id, OneCategory(), 1)).ExpectProblem(403, "forbidden");
        (await staff.PatchAsync($"stadiums/{stadium.Id}", new { active = false, version = 1 })).ExpectProblem(403, "forbidden");
        (await staff.GetAsync($"stadiums/{Guid.NewGuid()}")).ExpectProblem(404, "not_found");
        (await staff.GetAsync($"stadiums/{stadium.Id}/layouts/other")).ExpectProblem(404, "not_found");
    }

    [Fact]
    public async Task The_stadium_that_came_with_the_application_can_be_changed_like_any_other()
    {
        await using var own = new TicketingApp();
        await ((IAsyncLifetime)own).InitializeAsync();
        var admin = await own.StaffAsync();
        var before = (await admin.GetAsync($"stadiums/{own.Stadium.Id}")).Read<StadiumView>();
        Assert.Null(before.Design);
        Assert.False(before.Layout.TryGetProperty("format", out _));
        Assert.Equal((TestLayouts.GrandOasis.Version, null), (before.Versions.Single().LayoutVersion, before.Versions.Single().CreatedBy));
        await own.MatchAsync();
        await own.MatchAsync(kickoffIn: TimeSpan.FromMinutes(-119));
        await own.MatchAsync(kickoffIn: TimeSpan.FromMinutes(-121));

        var after = (await ChangeAsync(admin, own.Stadium.Id, TestDrafts.Single(), before.Version)).Read<StadiumView>();

        Assert.Equal([(after.LayoutVersion, 0), (before.LayoutVersion, 2)], after.Versions.Select(row => (row.LayoutVersion, row.UpcomingMatches)));
        Assert.Equal(TestLayouts.GrandOasis.Document.ToArray(), (await admin.GetAsync($"stadiums/{own.Stadium.Id}/layouts/{before.LayoutVersion}")).Bytes);
        Assert.Equal(TestLayouts.GrandOasis.Document.ToArray(), (await own.Visitor().GetAsync($"stadiums/grand-oasis/layout?v={before.LayoutVersion}")).Bytes);

        // Its own seats, as the builder sends them, satisfy the rules as well.
        var again = (await ChangeAsync(admin, own.Stadium.Id, GrandOasisAgain(), after.Version)).Read<StadiumView>();
        Assert.Equal((55_668, 55_668, 3), (again.SeatCount, again.SellableSeats, again.Versions.Count));
        Assert.Equal(before.Categories.Select(row => (row.Id, row.Seats)), again.Categories.Select(row => (row.Id, row.Seats)));
    }

    private static JsonObject GrandOasisAgain()
    {
        var file = JsonNode.Parse(TestLayouts.GrandOasis.Document.Span)!.AsObject();
        var (bowl, tiers) = (file["shape"]!["bowl"]!, file["shape"]!["tiers"]!.AsArray());
        var draft = TestDrafts.Single();
        draft["categories"] = new JsonArray([.. Enumerable.Range(1, 4).Select(id =>
            (JsonNode)new JsonObject { ["id"] = id, ["name"] = new JsonObject { ["ar"] = $"فئة {id}", ["en"] = $"Category {id}" }, ["color"] = "#123456" })]);
        draft["shape"] = new JsonObject
        {
            ["kind"] = "stands", ["seatWidth"] = bowl["seatWidth"]!.DeepClone(), ["aisle"] = bowl["aisle"]!.DeepClone(),
            ["tiers"] = new JsonArray([.. tiers.Select(tier => (JsonNode)new JsonObject(
                new[] { "id", "rows", "innerOffset", "baseY", "rowDepth", "rowRise" }.Select(name => KeyValuePair.Create(name, (JsonNode?)tier![name]!.DeepClone()))))]),
            ["stands"] = new JsonArray(new JsonObject
            {
                ["id"] = "ring",
                ["edge"] = new JsonObject
                {
                    ["type"] = "arc", ["cx"] = 0, ["cz"] = 0, ["a"] = bowl["a"]!.DeepClone(), ["b"] = bowl["b"]!.DeepClone(), ["span"] = null,
                },
                ["blocks"] = new JsonArray([.. tiers.Select(tier => tier!["blocks"]!.DeepClone())]),
            }),
        };
        draft["blocks"] = new JsonArray([.. file["blocks"]!.AsArray().Select(block => (JsonNode)new JsonObject
        {
            ["stand"] = "ring", ["tier"] = block!["tier"]!.DeepClone(), ["label"] = block["label"]!.DeepClone(), ["category"] = block["category"]!.DeepClone(),
            ["rows"] = new JsonArray([.. block["rows"]!.AsArray().Select(row => row![2]!.DeepClone())]),
        })]);
        return draft;
    }

    /// <summary>The first block closed to category 1, the second to nobody.</summary>
    private static JsonObject OneCategory()
    {
        var draft = TestDrafts.Single().With("categories[1]", null).With("blocks[1].category", "0").With("design.gap", "9");
        draft["blocks"]![1]!.AsObject().Remove("away");
        return draft;
    }

    private static async Task<StadiumView> CreateAsync(TestClient admin, string name) =>
        (await admin.PostAsync("stadiums", TestDrafts.New(TestDrafts.Single(), name))).Read<StadiumView>(201);

    private static Task<ApiResponse> ChangeAsync(TestClient admin, Guid stadium, JsonObject draft, int version) =>
        admin.PutAsync($"stadiums/{stadium}/layout", TestDrafts.Change(draft, version));

    private async Task<PlannedMatch> PlanAsync(TestClient admin, Guid stadium, params int[] categories) =>
        (await admin.PostAsync("matches", Match(stadium, categories))).Read<PlannedMatch>(201);

    private object Match(Guid stadium, params int[] categories) => new
    {
        competitionId = app.CompetitionId,
        homeTeamId = app.TeamIds[2],
        awayTeamId = app.TeamIds[3],
        stadiumId = stadium,
        kickoffAt = MatchesRules.WholeSeconds(app.Now.AddDays(20 + Interlocked.Increment(ref kickoffs))),
        prices = categories.Select(categoryId => new { categoryId, priceMinor = 60_000 }),
    };

    private Task<List<Audit.AuditEntry>> AuditAsync(TestClient staff, Guid stadium) => app.DbAsync(db => db.AuditEntries.AsNoTracking()
        .Where(entry => entry.ActorId == staff.UserId && entry.SubjectKind == "stadium" && entry.SubjectId == stadium.ToString())
        .OrderBy(entry => entry.Id).ToListAsync());

    private sealed record PlannedMatch(Guid Id, string Slug, string LayoutVersion, IReadOnlyList<MatchCategory> Categories);
}

/// <summary><see cref="PanelStadiumDetail"/> as a client reads it.</summary>
public sealed record StadiumView(
    Guid Id, string Slug, Common.Localized Name, Common.Localized City, string TimeZone, IReadOnlyList<PanelSeatCategory> Categories,
    string LayoutVersion, int SeatCount, int SellableSeats, bool Active, int UpcomingMatches, int Version,
    JsonElement? Design, JsonElement Layout, IReadOnlyList<PanelLayoutVersion> Versions);
