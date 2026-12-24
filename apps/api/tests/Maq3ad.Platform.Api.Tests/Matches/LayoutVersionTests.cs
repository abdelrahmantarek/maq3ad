using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Matches;
using Maq3ad.Platform.Api.Tests.Harness;
using Maq3ad.Platform.Api.Tests.Ticketing;
using Maq3ad.Platform.Api.Ticketing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Matches;

/// <summary>A match stays on the layout it was planned with, whatever becomes of its stadium.</summary>
public sealed class LayoutVersionTests(LayoutVersionTests.RebuiltStadium app) : IClassFixture<LayoutVersionTests.RebuiltStadium>
{
    [Fact]
    public async Task The_document_in_the_database_is_the_committed_file_byte_for_byte()
    {
        var committed = TestLayouts.GrandOasis;

        var stored = await app.DbAsync(db => db.StadiumLayoutDocuments.SingleAsync(row => row.Version == committed.Version));
        var version = await app.DbAsync(db => db.StadiumLayoutVersions.SingleAsync(row => row.Version == committed.Version));
        var served = await app.Visitor().GetAsync($"stadiums/grand-oasis/layout?v={committed.Version}");

        Assert.True(committed.Document.Span.SequenceEqual(stored.Document));
        Assert.True(committed.Document.Span.SequenceEqual(served.Bytes));
        Assert.Equal((55_668, 55_668, null, null), (version.SeatCount, version.SellableSeats, version.CreatedBy, stored.Design));
    }

    [Fact]
    public async Task A_match_sold_before_the_stadium_was_rebuilt_goes_on_as_it_was()
    {
        var (match, order) = (app.OldMatch, app.OldOrder);
        var gate = await app.StaffAsync();

        var detail = (await app.Visitor().GetAsync($"matches/{await app.MatchRowAsync(match, row => row.Slug)}")).Json;
        Assert.Equal((TestLayouts.GrandOasis.Version, 55_668), (detail.GetProperty("layoutVersion").GetString(), detail.GetProperty("seatCount").GetInt32()));
        Assert.Equal([1, 2, 3, 4], detail.GetProperty("categories").EnumerateArray().Select(category => category.GetProperty("id").GetInt32()));

        // Seats that only the old layout has are still sold, under the old names and prices.
        var late = await app.BuyAsync(await app.GuestAsync(), match, 55_667);
        Assert.Equal(("332", 20, 41, 4), (late.Seats[0].Block, late.Seats[0].Row, late.Seats[0].Number, late.Seats[0].CategoryId));
        var seats = await app.SeatsAsync(app.Visitor(), match);
        Assert.Equal([0, TicketingApp.FirstClass, 55_667], seats.Taken());

        var sales = (await gate.GetAsync($"matches/{match}/sales")).Read<MatchSales>();
        Assert.Equal((3, 55_668, 55_665), (sales.Sold, sales.SeatCount, sales.Available));
        Assert.Equal([1, 2, 3, 4], sales.ByCategory.Select(row => row.CategoryId));

        var admitted = (await gate.PostAsync("check-in", new { code = order.Tickets[0].Code, matchId = match })).Read<CheckInOutcome>();
        Assert.Equal(("admitted", "101", "Category 3"), (admitted.Result, admitted.Ticket!.Block, admitted.Ticket.Category.En));

        // Its prices refer to its own categories, not to those of the stadium.
        var version = await app.MatchRowAsync(match, row => row.Version);
        (await gate.PatchAsync($"matches/{match}", new { version, prices = new[] { new { categoryId = 5, priceMinor = 50_000 } } }))
            .ExpectInvalid("prices[0].categoryId", "invalid");
        (await gate.PatchAsync($"matches/{match}", new
        {
            version, prices = new[] { 1, 2, 3, 4 }.Select(categoryId => new { categoryId, priceMinor = 50_000 }),
        })).Expect(200);
    }

    [Fact]
    public async Task A_new_match_is_planned_on_the_current_layout()
    {
        var staff = await app.StaffAsync();
        (await PlanAsync(staff, 1)).ExpectInvalid("prices[0].categoryId", "invalid");

        var planned = (await PlanAsync(staff, 5, 6)).Read<PanelMatchView>(201);

        Assert.Equal([(5, "Terrace"), (6, "Family")], planned.Categories.Select(category => (category.Id, category.Name.En)));
        Assert.Equal((app.Rebuilt.Version, 30), await app.MatchRowAsync(planned.Id, row => new ValueTuple<string, int>(row.LayoutVersion, row.SeatCount)));
        Assert.Equal(20, planned.SeatsLeft);

        // Block 102 is closed: shown as taken, refused when asked for, and in no number of seats to sell.
        var guest = await app.GuestAsync();
        Assert.Equal(Enumerable.Range(10, 10), (await app.SeatsAsync(guest, planned.Id)).Taken());
        (await app.HoldAsync(guest, planned.Id, 9, 10)).ExpectProblem(400, "invalid_seat");
        (await app.HoldAsync(guest, planned.Id, 9, 20)).Expect(200);
        var sales = (await staff.GetAsync($"matches/{planned.Id}/sales")).Read<MatchSales>();
        Assert.Equal((20, 18, 2), (sales.SeatCount, sales.Available, sales.Held));
        var overview = (await staff.GetAsync("matches/overview?days=7")).Read<MatchesOverview>();
        Assert.Equal(20, overview.ByMatch.Single(row => row.MatchId == planned.Id).SeatCount);
    }

    [Fact]
    public async Task Each_version_of_a_layout_has_its_own_address()
    {
        var visitor = app.Visitor();

        var old = await visitor.GetAsync($"stadiums/grand-oasis/layout?v={TestLayouts.GrandOasis.Version}");
        var rebuilt = await visitor.GetAsync($"stadiums/grand-oasis/layout?v={app.Rebuilt.Version}");
        var current = await visitor.GetAsync("stadiums/grand-oasis/layout");

        Assert.Equal((55_668, 30, 30), (Seats(old), Seats(rebuilt), Seats(current)));
        Assert.Equal((31_536_000d, 31_536_000d, 3_600d), (MaxAge(old), MaxAge(rebuilt), MaxAge(current)));
        Assert.NotEqual(old.Message.Headers.ETag, rebuilt.Message.Headers.ETag);
        foreach (var unknown in new[] { "nothing", "", new string('9', 500), app.Rebuilt.Version.ToUpperInvariant() })
        {
            // A guess at a version is an error, never another layout: its seats would be the wrong ones.
            var refused = await visitor.GetAsync($"stadiums/grand-oasis/layout?v={unknown}&again");
            if (unknown.Length == 0)
            {
                Assert.Equal((30, 3_600d), (Seats(refused), MaxAge(refused)));
                continue;
            }

            refused.ExpectProblem(404, "not_found");
            Assert.NotEqual(true, refused.Message.Headers.CacheControl?.Public);
        }

        (await visitor.GetAsync($"stadiums/elsewhere/layout?v={app.Rebuilt.Version}")).ExpectProblem(404, "not_found");

        static int Seats(ApiResponse layout) => layout.Json.GetProperty("seatCount").GetInt32();

        static double MaxAge(ApiResponse layout) => layout.Message.Headers.CacheControl!.MaxAge!.Value.TotalSeconds;
    }

    [Fact]
    public async Task The_database_refuses_to_change_or_delete_a_layout()
    {
        await Assert.ThrowsAnyAsync<Exception>(() => app.DbAsync(db =>
            db.StadiumLayoutVersions.ExecuteUpdateAsync(set => set.SetProperty(row => row.SeatCount, 1))));
        await Assert.ThrowsAnyAsync<Exception>(() => app.DbAsync(db =>
            db.StadiumLayoutDocuments.ExecuteUpdateAsync(set => set.SetProperty(row => row.Design, "{}"))));
        await Assert.ThrowsAnyAsync<Exception>(() => app.DbAsync(db => db.StadiumLayoutDocuments.ExecuteDeleteAsync()));
        await Assert.ThrowsAnyAsync<Exception>(() => app.DbAsync(db =>
            db.StadiumLayoutVersions.Where(row => row.Version == app.Rebuilt.Version).ExecuteDeleteAsync()));
    }

    /// <summary>The way of a database that is in use: matches and their categories from before layouts had versions.</summary>
    [Fact]
    public async Task What_was_sold_before_layouts_had_versions_is_there_afterwards()
    {
        await using var own = await SoldBeforeAsync();
        var before = await SnapshotAsync(own);

        await own.DbAsync(db => db.GetService<IMigrator>().MigrateAsync("20261224014413_PaymentsInSaudiRiyals"));
        Assert.Equal(0, await CountAsync(own, "StadiumLayoutDocuments"));
        await own.DbAsync(db => db.GetService<IMigrator>().MigrateAsync());
        // The migration knows the versions and categories; the document is in a file.
        Assert.Empty(await own.DbAsync(db => db.StadiumLayoutDocuments.ToListAsync()));
        await own.UseAsync(services => services.GetRequiredService<DatabaseInitializer>().MigrateAsync(CancellationToken.None));

        Assert.Equal(before, await SnapshotAsync(own));
        var stored = await own.DbAsync(db => db.StadiumLayoutDocuments.SingleAsync(row => row.Key == "grand-oasis"));
        Assert.True(TestLayouts.GrandOasis.Document.Span.SequenceEqual(stored.Document));
        Assert.True(await own.DbAsync(db => db.Stadiums.AllAsync(row => row.Active && row.Version == 1)));
    }

    private static async Task<TicketingApp> SoldBeforeAsync()
    {
        var own = new TicketingApp();
        await ((IAsyncLifetime)own).InitializeAsync();
        await own.BuyAsync(await own.GuestAsync(), await own.MatchAsync(), 0, TicketingApp.FirstClass);
        return own;
    }

    /// <summary>Everything about layouts that has to survive, and the claims that depend on it.</summary>
    private static Task<string> SnapshotAsync(TestApp app) => app.DbAsync(async db => System.Text.Json.JsonSerializer.Serialize(new
    {
        Versions = await db.StadiumLayoutVersions.AsNoTracking().Include(row => row.Categories.OrderBy(category => category.CategoryId)).OrderBy(row => row.Key)
            .Select(row => new { row.Key, row.Version, row.SeatCount, row.SellableSeats, row.CreatedBy, row.Categories }).ToListAsync(),
        Matches = await db.Matches.AsNoTracking().OrderBy(row => row.Id)
            .Select(row => new { row.Id, row.LayoutKey, row.LayoutVersion, row.SeatCount }).ToListAsync(),
        Claims = await db.SeatClaims.AsNoTracking().OrderBy(row => row.Seat).Select(row => new { row.MatchId, row.Seat }).ToListAsync(),
    }));

    private static async Task<int> CountAsync(TestApp app, string table) => await app.DbAsync(db => db.Database
        .SqlQuery<int>($"SELECT count(*)::int AS \"Value\" FROM pg_tables WHERE schemaname = 'platform' AND tablename = {table}").SingleAsync());

    private Task<ApiResponse> PlanAsync(TestClient staff, params int[] categories) => staff.PostAsync("matches", new
    {
        requestId = TestClient.NewRequestId(),
        competitionId = app.CompetitionId,
        round = new { ar = "الجولة 1", en = "Round 1" },
        homeTeamId = app.TeamIds[2],
        awayTeamId = app.TeamIds[3],
        stadiumId = app.Stadium.Id,
        kickoffAt = MatchesRules.WholeSeconds(app.Now.AddDays(20)),
        prices = categories.Select(categoryId => new { categoryId, priceMinor = 60_000 }),
    });

    /// <summary>
    /// The stadium after its first match was put on sale: three small blocks, the middle one closed, and
    /// other categories.
    /// </summary>
    public sealed class RebuiltStadium : TicketingApp, IAsyncLifetime
    {
        public StadiumLayout Rebuilt { get; } = StadiumLayout.Parse("""
            {"format":2,"key":"grand-oasis","version":"u-00000000000000a1","seatCount":30,"blocks":[
              {"index":0,"label":"101","tier":1,"stand":"s","category":5,"seatStart":0,"seatCount":10,"rows":[[1,0,5],[2,5,5]]},
              {"index":1,"label":"102","tier":1,"stand":"s","category":0,"seatStart":10,"seatCount":10,"rows":[[1,10,5],[2,15,5]]},
              {"index":2,"label":"103","tier":1,"stand":"s","category":6,"away":true,"seatStart":20,"seatCount":10,"rows":[[1,20,5],[2,25,5]]}]}
            """u8.ToArray());

        public Guid OldMatch { get; private set; }

        public TicketOrderInfo OldOrder { get; private set; } = null!;

        async Task IAsyncLifetime.InitializeAsync()
        {
            await InitializeSeasonAsync();
            OldMatch = await MatchAsync(kickoffIn: TimeSpan.FromHours(2.9));
            OldOrder = await BuyAsync(await GuestAsync(), OldMatch, 0, FirstClass);
            await DbAsync(async db =>
            {
                var version = new StadiumLayoutVersion
                {
                    Key = Rebuilt.Key, Version = Rebuilt.Version, SeatCount = Rebuilt.SeatCount, SellableSeats = Rebuilt.SellableSeats, CreatedAt = Now,
                };
                version.Categories.Add(new StadiumLayoutCategory { CategoryId = 5, Name = new("المدرج", "Terrace"), Color = "#112233" });
                version.Categories.Add(new StadiumLayoutCategory { CategoryId = 6, Name = new("العائلات", "Family"), Color = "#445566" });
                db.StadiumLayoutVersions.Add(version);
                db.StadiumLayoutDocuments.Add(new StadiumLayoutDocument
                {
                    Key = Rebuilt.Key, Version = Rebuilt.Version, Document = Rebuilt.Document.ToArray(),
                });
                var stadium = await db.Stadiums.Include(row => row.Categories).SingleAsync(row => row.Id == Stadium.Id);
                stadium.LayoutVersion = Rebuilt.Version;
                stadium.SeatCount = Rebuilt.SeatCount;
                stadium.Categories.Clear();
                await db.SaveChangesAsync();
            });
        }
    }
}
