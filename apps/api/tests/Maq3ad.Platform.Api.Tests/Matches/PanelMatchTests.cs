using System.Text.Json;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Matches;
using Maq3ad.Platform.Api.Tests.Harness;
using Maq3ad.Platform.Api.Tests.Ticketing;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Tests.Matches;

/// <summary>Planning, changing and following matches in the staff panel.</summary>
public sealed class PanelMatchTests(TicketingApp app) : IClassFixture<TicketingApp>
{
    [Fact]
    public async Task A_new_match_is_on_the_site_at_once()
    {
        var admin = await app.StaffAsync();
        var kickoffAt = Day(100);

        var created = (await admin.PostAsync("matches", New(kickoffAt))).Read<PanelMatchView>(201);

        Assert.Equal((kickoffAt, kickoffAt.AddHours(-1), "onSale", 0, 1), (created.KickoffAt, created.SalesCloseAt, created.SalesStatus, created.Sold, created.Version));
        Assert.Equal([1, 3], created.Categories.Select(category => category.Id));
        Assert.Equal((7_512 + 25_088, 47_250L), (created.SeatsLeft!.Value, created.FromTotalMinor!.Value));
        var seen = (await app.Visitor().GetAsync($"matches/{created.Slug}")).Json;
        Assert.Equal(created.Id, seen.GetProperty("id").GetGuid());
        Assert.Equal("Quarter-final", seen.GetProperty("round").GetProperty("en").GetString());
        (await app.HoldAsync(await app.GuestAsync(), created.Id, TicketingApp.FirstClass)).Expect(200);

        // The same pairing again gets an address of its own.
        var second = (await admin.PostAsync("matches", New(kickoffAt.AddDays(1)))).Read<PanelMatchView>(201);
        Assert.Equal($"{created.Slug}-2", second.Slug);
        Assert.Equal(["match.create", "match.create"], await AuditAsync(admin));
    }

    [Fact]
    public async Task A_double_click_does_not_plan_the_match_twice()
    {
        var admin = await app.StaffAsync();
        var kickoffAt = Day(120);

        var answers = await TestApp.RaceAsync(4, _ => admin.PostAsync("matches", New(kickoffAt)));

        Assert.Single(answers, answer => answer.Status == 201);
        Assert.All(answers.Where(answer => answer.Status != 201), answer => answer.ExpectProblem(409, "stadium_busy"));
    }

    [Fact]
    public async Task What_a_new_match_must_contain()
    {
        var admin = await app.StaffAsync();
        var problem = (await admin.PostAsync("matches", new { })).ExpectProblem(400, "validation_failed");
        Assert.Equal(
            ["awayTeamId", "competitionId", "homeTeamId", "kickoffAt", "prices", "stadiumId"],
            problem.Errors!.Select(error => error.Field).Distinct().Order());

        (await admin.PostAsync("matches", New(Day(130), home: app.TeamIds[1]))).ExpectInvalid("awayTeamId", "invalid");
        (await admin.PostAsync("matches", New(app.Now.AddDays(-1)))).ExpectInvalid("kickoffAt", "out_of_range");
        (await admin.PostAsync("matches", New(Day(130), competition: Guid.NewGuid()))).ExpectInvalid("competitionId", "invalid");
        (await admin.PostAsync("matches", New(Day(130), prices: [Price(1, 0)]))).ExpectInvalid("prices[0].priceMinor", "out_of_range");
        (await admin.PostAsync("matches", New(Day(130), prices: [Price(1, 10), Price(9, 10)]))).ExpectInvalid("prices[1].categoryId", "invalid");
        (await admin.PostAsync("matches", New(Day(130), prices: [Price(1, 10), Price(1, 20)]))).ExpectInvalid("prices");
        (await admin.PostAsync("matches", New(Day(130), salesCloseAt: app.Now.AddDays(-1)))).ExpectInvalid("salesCloseAt", "out_of_range");
    }

    [Fact]
    public async Task Changes_need_the_version_they_are_based_on()
    {
        var admin = await app.StaffAsync();
        var match = await app.MatchAsync();

        (await admin.PatchAsync($"matches/{match}", new { salesPaused = true })).ExpectInvalid("version", "required");
        var paused = (await admin.PatchAsync($"matches/{match}", new { salesPaused = true, version = 1 })).Read<PanelMatchView>();
        (await admin.PatchAsync($"matches/{match}", new { salesPaused = false, version = 1 })).ExpectProblem(409, "version_conflict");

        Assert.Equal(("closed", true, 2), (paused.SalesStatus, paused.SalesPaused, paused.Version));
        (await app.HoldAsync(await app.GuestAsync(), match, 1)).ExpectProblem(409, "sales_closed");
        (await admin.PatchAsync($"matches/{match}", new { salesPaused = false, version = 2 })).Expect(200);
        (await app.HoldAsync(await app.GuestAsync(), match, 1)).Expect(200);
        Assert.Equal(["match.pauseSales", "match.resumeSales"], await AuditAsync(admin));
        (await admin.PatchAsync($"matches/{Guid.NewGuid()}", new { version = 1 })).ExpectProblem(404, "not_found");
    }

    [Fact]
    public async Task New_prices_change_the_version_and_only_the_categories_that_were_sent()
    {
        var admin = await app.StaffAsync();
        var match = await app.MatchAsync(categories: [1, 2]);

        var changed = (await admin.PatchAsync($"matches/{match}", new { version = 1, prices = new[] { Price(2, 55_500), Price(4, 9_900) } }))
            .Read<PanelMatchView>();

        Assert.Equal(2, changed.Version);
        Assert.Equal([(1, 120_000L), (2, 55_500L), (4, 9_900L)], changed.Categories.Select(category => (category.Id, category.PriceMinor)));
        Assert.False((await app.SeatsAsync(app.Visitor(), match)).IsTaken(31_668));
        Assert.Equal(["match.update"], await AuditAsync(admin));
    }

    [Fact]
    public async Task Moving_a_match_needs_a_reason_and_a_free_evening_and_takes_the_sales_along()
    {
        var admin = await app.StaffAsync();
        var (match, other) = (await app.MatchAsync(kickoffIn: TimeSpan.FromDays(200)), await app.MatchAsync(kickoffIn: TimeSpan.FromDays(201)));
        var (before, busy) = (await app.MatchRowAsync(match, row => row.KickoffAt), await app.MatchRowAsync(other, row => row.KickoffAt));

        (await admin.PatchAsync($"matches/{match}", new { version = 1, kickoffAt = before.AddHours(5) })).ExpectInvalid("reason", "required");
        (await admin.PatchAsync($"matches/{match}", new { version = 1, kickoffAt = busy.AddMinutes(90), reason = "Television" }))
            .ExpectProblem(409, "stadium_busy");
        var moved = (await admin.PatchAsync($"matches/{match}", new { version = 1, kickoffAt = before.AddHours(5), reason = "Television" }))
            .Read<PanelMatchView>();

        Assert.Equal((before.AddHours(5), before.AddHours(4)), (moved.KickoffAt, moved.SalesCloseAt));
        Assert.Equal(["match.reschedule"], await AuditAsync(admin));
    }

    [Fact]
    public async Task Planning_is_for_admins_and_looking_is_for_all_staff()
    {
        var staff = await app.StaffAsync(StaffRoles.Staff);
        var match = await app.MatchAsync();

        (await staff.PostAsync("matches", New(Day(140)))).ExpectProblem(403, "forbidden");
        (await staff.PatchAsync($"matches/{match}", new { version = 1, salesPaused = true })).ExpectProblem(403, "forbidden");
        (await staff.PostAsync($"matches/{match}/cancel", new { version = 1, reason = "x", requestId = TestClient.NewRequestId() }))
            .ExpectProblem(403, "forbidden");
        foreach (var path in new[]
        {
            "matches", $"matches/{match}", $"matches/{match}/sales", "matches/overview", "teams", "competitions", "stadiums",
        })
        {
            (await staff.GetAsync(path)).Expect(200);
            (await app.Visitor("api/panel/v1").GetAsync(path)).ExpectProblem(401, "unauthenticated");
        }
    }

    [Fact]
    public async Task Sales_count_sold_and_held_seats_by_category_and_day()
    {
        var staff = await app.StaffAsync(StaffRoles.Staff);
        var match = await app.MatchAsync(categories: [1, 3]);
        await app.BuyAsync(await app.GuestAsync(), match, 0, 1);
        app.Clock.Advance(TimeSpan.FromDays(2));
        await app.BuyAsync(await app.GuestAsync(), match, TicketingApp.FirstClass);
        (await app.HoldAsync(await app.GuestAsync(), match, 5, 6, 7)).Expect(200);
        staff = await app.StaffAsync(StaffRoles.Staff);

        var sales = (await staff.GetAsync($"matches/{match}/sales")).Read<MatchSales>();

        Assert.Equal((3, 3, 210_000L, 0), (sales.Sold, sales.Held, sales.RevenueMinor, sales.CheckedIn));
        Assert.Equal(7_512 + 25_088 - 6, sales.Available);
        Assert.Equal([(1, 1, 0, 126_000L), (2, 0, 0, 0L), (3, 2, 3, 84_000L), (4, 0, 0, 0L)],
            sales.ByCategory.Select(row => (row.CategoryId, row.Sold, row.Held, row.RevenueMinor)));
        Assert.Equal([2, 0, 1], sales.ByDay.Select(day => day.Tickets));
        Assert.Equal(sales.RevenueMinor, sales.ByDay.Sum(day => day.RevenueMinor));
        var panel = (await staff.GetAsync($"matches/{match}")).Read<PanelMatchView>();
        Assert.Equal((3, 3, 210_000L), (panel.Sold, panel.Held, panel.RevenueMinor));

        var overview = (await staff.GetAsync("matches/overview?days=7")).Read<MatchesOverview>();
        Assert.Equal((7, 3), (overview.ByDay.Count, overview.ByMatch.Single(row => row.MatchId == match).Sold));
        (await staff.GetAsync("matches/overview?days=8")).ExpectInvalid("days");
        (await staff.GetAsync($"matches/{Guid.NewGuid()}/sales")).ExpectProblem(404, "not_found");
    }

    [Fact]
    public async Task The_form_of_a_new_match_knows_the_stadiums_categories()
    {
        var stadiums = (await (await app.StaffAsync()).GetAsync("stadiums")).Read<List<PanelStadium>>();

        Assert.Equal(["blue-coral", "grand-oasis", "white-sail"], stadiums.Select(row => row.Slug).Order(StringComparer.Ordinal));
        var stadium = stadiums.Single(row => row.Slug == "grand-oasis");
        Assert.Equal([(1, 7_512), (2, 11_068), (3, 25_088), (4, 12_000)], stadium.Categories.Select(category => (category.Id, category.Seats)));
    }

    /// <summary>20:00 or so, so many days from now, in whole seconds.</summary>
    private DateTimeOffset Day(int days) => MatchesRules.WholeSeconds(app.Now.AddDays(days));

    private static object Price(int categoryId, long priceMinor) => new { categoryId, priceMinor };

    private object New(
        DateTimeOffset kickoffAt, Guid? home = null, Guid? competition = null, object[]? prices = null, DateTimeOffset? salesCloseAt = null) => new
    {
        competitionId = competition ?? app.CompetitionId,
        round = new Localized("ربع النهائي", "Quarter-final"),
        homeTeamId = home ?? app.TeamIds[2],
        awayTeamId = home ?? app.TeamIds[3],
        stadiumId = app.Stadium.Id,
        kickoffAt,
        salesCloseAt,
        prices = prices ?? [Price(1, 90_000), Price(3, 45_000)],
    };

    private Task<List<string>> AuditAsync(TestClient staff) => app.DbAsync(db =>
        db.AuditEntries.Where(entry => entry.ActorId == staff.UserId).OrderBy(entry => entry.At).Select(entry => entry.Action).ToListAsync());
}
