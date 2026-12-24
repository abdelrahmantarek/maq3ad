using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Matches;
using Maq3ad.Platform.Api.Tests.Harness;
using Maq3ad.Platform.Api.Tests.Matches;
using Maq3ad.Platform.Api.Ticketing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Core;

/// <summary>
/// The migration that moved the places to Riyadh, Jeddah and Dammam, on a database that is in use: the sample season as
/// it was before, in one stadium on the clocks of Cairo, and what staff and visitors added to it.
/// </summary>
public sealed class SaudiCitiesTests
{
    private const string BeforeLayouts = "20261224014413_PaymentsInSaudiRiyals";
    private const string Before = "20261224051137_AddStadiumLayoutVersions";
    private const string OldLayout = "16yc-bpr19z";

    /// <summary>The coming matches nobody has ordered tickets for; the first is sold out, the last not on sale yet.</summary>
    private static readonly string[] Movable =
        ["dune-tigers-v-oasis-falcons", "marsa-stars-v-plain-eagles", "oasis-falcons-v-plateau-knights", "marsa-stars-v-oasis-falcons"];

    [Fact]
    public async Task Every_place_keeps_its_local_time()
    {
        await using var app = await InUseAsync();
        await RunAsync(app,
            """
            INSERT INTO platform."PitchBlocks" ("Id", "PitchId", "StartsAt", "EndsAt", "Reason", "CreatedByName", "CreatedAt")
            SELECT id::uuid, (SELECT "Id" FROM platform."Pitches" ORDER BY "Slug" LIMIT 1), starts::timestamptz, ends::timestamptz, 'Test', 'Test', now()
            FROM (VALUES
              ('00000000-0000-0000-0000-0000000000a1', '2027-02-01 16:00+00', '2027-02-01 17:00+00'),
              ('00000000-0000-0000-0000-0000000000a2', '2027-02-01 17:00+00', '2027-02-01 18:00+00'),
              ('00000000-0000-0000-0000-0000000000a3', '2027-02-01 18:00+00', '2027-02-01 19:00+00'),
              ('00000000-0000-0000-0000-0000000000a4', '2027-07-01 17:00+00', '2027-07-01 18:00+00')) block (id, starts, ends);
            INSERT INTO platform."PitchOccupancies" ("Id", "PitchId", "StartsAt", "EndsAt", "BlockId")
            SELECT gen_random_uuid(), "PitchId", "StartsAt", "EndsAt", "Id" FROM platform."PitchBlocks" WHERE "Reason" = 'Test';
            UPDATE platform."TicketOrders" SET "NoticePreviousStartsAt" = '2027-01-10 18:00+00' WHERE "Status" = 'cancelled';
            """);
        var (clocks, moments, zones) = (await ClocksAsync(app), await MomentsAsync(app), await ZonesAsync(app));

        await MigrateAsync(app);

        Assert.Equal(["Africa/Cairo"], zones);
        Assert.Equal(["Asia/Riyadh"], await ZonesAsync(app));
        Assert.True(clocks.Count > 1_000);
        Assert.Equal(clocks, await ClocksAsync(app));
        Assert.Equal(moments, await MomentsAsync(app));
        // Eight in the evening is an hour earlier in Riyadh than in Cairo in winter, and the same moment in summer.
        Assert.Equal(
            ["2027-02-01T15:00:00Z", "2027-02-01T16:00:00Z", "2027-02-01T17:00:00Z", "2027-07-01T17:00:00Z"],
            await app.DbAsync(async db => (await db.PitchBlocks.Where(block => block.Reason == "Test").OrderBy(block => block.StartsAt)
                .Select(block => block.StartsAt).ToListAsync()).Select(at => at.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'")).ToArray()));
        Assert.True(await app.DbAsync(db => db.TicketOrders.AnyAsync(order => order.NoticePreviousStartsAt == new DateTimeOffset(2027, 1, 10, 17, 0, 0, TimeSpan.Zero))));

        // The rule against overlaps is back, and going back brings the other clock.
        await Assert.ThrowsAnyAsync<Exception>(() => RunAsync(app,
            """
            INSERT INTO platform."PitchOccupancies" ("Id", "PitchId", "StartsAt", "EndsAt", "BookingId")
            SELECT gen_random_uuid(), taken."PitchId", taken."StartsAt", taken."EndsAt", (SELECT "Id" FROM platform."PitchBookings" WHERE "Status" = 'cancelled' LIMIT 1)
            FROM platform."PitchOccupancies" taken LIMIT 1
            """));
        await MigrateAsync(app, Before);
        Assert.Equal(["Africa/Cairo"], await ZonesAsync(app));
        Assert.Equal(clocks, await ClocksAsync(app));
    }

    [Fact]
    public async Task Coming_matches_nobody_has_a_ticket_for_move_to_the_new_stadiums()
    {
        await using var app = await InUseAsync();
        var (tickets, matches) = (await TicketsAsync(app), await MatchesAsync(app));

        await MigrateAsync(app);

        Assert.Equal(tickets, await TicketsAsync(app));
        var after = await MatchesAsync(app);
        Assert.Equal(matches.Where(match => !Movable.Contains(match.Key)), after.Where(match => !Movable.Contains(match.Key)));
        Assert.Equal(
            ["white-sail", "blue-coral", "white-sail", "blue-coral"], Movable.Select(slug => after[slug].Layout));
        Assert.Equal([21_384, 0], new[] { after[Movable[0]].Sold, after[Movable[3]].Sold });
        Assert.All(Movable[1..3], slug => Assert.InRange(
            after[slug].Sold / (double)after[slug].Seats, (matches[slug].Sold / 55_668d) - 0.02, (matches[slug].Sold / 55_668d) + 0.02));

        // The seats of the blocks are written down in the migration; here they are compared with the documents.
        var layouts = new[] { "blue-coral", "white-sail" }.Select(key => StadiumLayout.Parse(TestLayouts.Built(key).Document)).ToDictionary(layout => layout.Key);
        var claims = await app.DbAsync(db => db.SeatClaims.AsNoTracking()
            .Join(db.Matches.Where(match => match.LayoutKey != "grand-oasis"), claim => claim.MatchId, match => match.Id, (claim, match) => new
            {
                match.LayoutKey, match.LayoutVersion, claim.Seat, claim.CategoryId, claim.PriceMinor, claim.FeeMinor, claim.ClaimedAt,
                Price = match.Prices.Single(price => price.CategoryId == claim.CategoryId).PriceMinor, match.SalesOpenAt,
            }).ToListAsync());
        Assert.All(claims, claim => Assert.Equal(
            (layouts[claim.LayoutKey].Version, layouts[claim.LayoutKey].CategoryOf(claim.Seat), claim.Price, claim.Price / 20),
            (claim.LayoutVersion, claim.CategoryId, claim.PriceMinor, claim.FeeMinor)));
        Assert.All(claims, claim => Assert.InRange(claim.ClaimedAt, claim.SalesOpenAt, app.Now));

        var cities = (await app.Visitor().GetAsync("matches?pageSize=50")).Json.GetProperty("items").EnumerateArray()
            .Select(match => match.GetProperty("stadium").GetProperty("city").GetProperty("en").GetString()!).Distinct().Order();
        Assert.Equal(["Dammam", "Jeddah", "Riyadh"], cities);

        // The builder can open the new stadiums, and a seat in one of them can be bought.
        Assert.Equal(2, await app.DbAsync(db => db.StadiumLayoutDocuments.CountAsync(document => document.Design != null)));
        var match = await app.DbAsync(db => db.Matches.SingleAsync(row => row.Slug == Movable[2]));
        var taken = await app.DbAsync(db => db.SeatClaims.Where(claim => claim.MatchId == match.Id).Select(claim => claim.Seat).ToListAsync());
        var free = Enumerable.Range(0, match.SeatCount).Except(taken).Last();
        (await (await app.GuestAsync()).PutAsync($"matches/{match.Id}/hold", new { seats = new[] { free } })).Expect(200);
    }

    [Fact]
    public async Task What_somebody_ordered_or_changed_stays_as_it_is()
    {
        await using var app = await InUseAsync();
        var staff = await app.StaffAsync();
        await RunAsync(app,
            $$"""
            INSERT INTO platform."SeatHolds" ("MatchId", "UserId", "Id", "CreatedAt", "ExpiresAt")
            SELECT "Id", '{{staff.UserId}}', gen_random_uuid(), now(), now() + interval '10 minutes' FROM platform."Matches" WHERE "Slug" = '{{Movable[1]}}';
            INSERT INTO platform."AuditEntries" ("Id", "At", "ActorId", "ActorRole", "Action", "SubjectKind", "SubjectId")
            SELECT gen_random_uuid(), now(), '{{staff.UserId}}', 'admin', 'match.update', 'match', "Id"::text FROM platform."Matches" WHERE "Slug" = '{{Movable[2]}}';
            UPDATE platform."TicketOrders" SET "MatchId" = (SELECT "Id" FROM platform."Matches" WHERE "Slug" = '{{Movable[3]}}')
            WHERE "Status" = 'cancelled';

            INSERT INTO platform."Areas" ("Id", "Slug", "NameAr", "NameEn", "SortOrder") VALUES (gen_random_uuid(), 'own-area', 'حي', 'Own area', 9);
            UPDATE platform."Facilities" SET "AddressAr" = 'شارع ٥، مدينة الواحة', "AddressEn" = 'Street 5, Oasis City' WHERE "Slug" = 'rawda-park';
            INSERT INTO platform."Stadiums" ("Id", "Slug", "NameAr", "NameEn", "CityAr", "CityEn", "TimeZone", "LayoutKey", "LayoutVersion", "SeatCount")
            VALUES (gen_random_uuid(), 'own-stadium', 'ملعب', 'Own stadium', 'مدينة الواحة', 'Oasis City', 'Africa/Cairo', 'grand-oasis', '{{OldLayout}}', 55668);
            UPDATE platform."PitchBookings" SET "ContactName" = 'Sample Fan' WHERE "Id" = (SELECT "Id" FROM platform."PitchBookings" ORDER BY "Id" LIMIT 1);
            UPDATE platform."PitchBookings" SET "ContactName" = 'Sample Smith' WHERE "Id" = (SELECT "Id" FROM platform."PitchBookings" ORDER BY "Id" OFFSET 1 LIMIT 1);
            """);
        var matches = await MatchesAsync(app);

        await MigrateAsync(app);

        var after = await MatchesAsync(app);
        Assert.Equal("white-sail", after[Movable[0]].Layout);
        Assert.All(matches.Keys.Except([Movable[0]]), slug => Assert.Equal(matches[slug], after[slug]));
        Assert.Equal(("own-stadium", "Oasis City", "Asia/Riyadh"), await app.DbAsync(db => db.Stadiums.Where(row => row.Slug == "own-stadium")
            .Select(row => new ValueTuple<string, string, string>(row.Slug, row.City.En, row.TimeZone)).SingleAsync()));
        Assert.Equal("Street 5, Oasis City", await app.DbAsync(db => db.Facilities.Where(row => row.Slug == "rawda-park").Select(row => row.Address.En).SingleAsync()));
        Assert.Equal("City Centre, Riyadh", await app.DbAsync(db => db.Facilities.Where(row => row.Slug == "midan-hall").Select(row => row.Address.En).SingleAsync()));
        Assert.Equal(
            ["centre Riyadh", "nakheel Riyadh", "own-area Riyadh", "rawda Dammam", "waterfront Jeddah", "zaytoun Dammam"],
            await app.DbAsync(db => db.Areas.OrderBy(row => row.Slug).Select(row => row.Slug + " " + row.City.En).ToArrayAsync()));

        // Only the names demo mode made up are changed.
        Assert.Empty(await app.FindTextAsync("تجريبي"));
        Assert.Equal(["PitchBookings.ContactName"], await app.FindTextAsync("Sample "));
        Assert.Equal((1, 1), await app.DbAsync(async db => (
            await db.PitchBookings.CountAsync(row => row.ContactName == "Fan"), await db.PitchBookings.CountAsync(row => row.ContactName == "Sample Smith"))));
        Assert.Equal(12, await app.DbAsync(db => db.TicketOrders.CountAsync(row => EF.Functions.Like(row.ContactName!, "ضيف %"))));
    }

    [Fact]
    public async Task A_platform_without_the_sample_season_gets_no_stadiums()
    {
        await using var app = await TestApp.StartAsync(_ => { });
        await app.DbAsync(db => db.GetService<IMigrator>().MigrateAsync(Before));

        await MigrateAsync(app);

        Assert.False(await app.DbAsync(db => db.Stadiums.AnyAsync()));
        Assert.Equal(3, await app.DbAsync(db => db.StadiumLayoutDocuments.CountAsync()));
    }

    /// <summary>The seeded season put back to what the version before made of it.</summary>
    private static async Task<TestApp> InUseAsync()
    {
        var app = new SeededTestApp();
        await app.InitializeAsync();
        await RunAsync(app,
            $"""
            DELETE FROM platform."SeatClaims" claim USING platform."Matches" match
            WHERE match."Id" = claim."MatchId" AND match."LayoutKey" <> 'grand-oasis' AND claim."OrderId" IS NULL;
            UPDATE platform."Matches" SET "LayoutKey" = 'grand-oasis', "LayoutVersion" = '{OldLayout}', "SeatCount" = 55668,
              "StadiumId" = (SELECT "Id" FROM platform."Stadiums" WHERE "Slug" = 'grand-oasis');
            DELETE FROM platform."SeatCategories" WHERE "StadiumId" IN (SELECT "Id" FROM platform."Stadiums" WHERE "Slug" <> 'grand-oasis');
            DELETE FROM platform."Stadiums" WHERE "Slug" <> 'grand-oasis';
            UPDATE platform."Stadiums" SET "CityAr" = 'مدينة الواحة', "CityEn" = 'Oasis City';
            UPDATE platform."Facilities"
            SET "AddressAr" = regexp_replace("AddressAr", '، .*$', '، مدينة الواحة'), "AddressEn" = regexp_replace("AddressEn", ', .*$', ', Oasis City');
            UPDATE platform."TicketOrders" SET "ContactName" = regexp_replace("ContactName", '^ضيف ', 'ضيف تجريبي ') WHERE "ContactName" <> 'عضو مقعد';
            UPDATE platform."TicketOrders" SET "ContactName" = 'عضو تجريبي' WHERE "ContactName" = 'عضو مقعد';
            UPDATE platform."Users" SET "Name" = 'عضو تجريبي' WHERE "Name" = 'عضو مقعد';

            INSERT INTO platform."SeatClaims" ("MatchId", "Seat", "CategoryId", "PriceMinor", "FeeMinor", "ClaimedAt")
            SELECT match."Id", seat, price."CategoryId", price."PriceMinor", price."PriceMinor" / 20,
                   match."SalesOpenAt" + (now() - match."SalesOpenAt") * (seat % 1000) / 1000.0
            FROM (VALUES ('{Movable[0]}', 1), ('{Movable[1]}', 12), ('{Movable[2]}', 33)) sold (slug, every)
            JOIN platform."Matches" match ON match."Slug" = sold.slug
            CROSS JOIN LATERAL generate_series(0, 55667, sold.every) seat
            JOIN platform."MatchPrices" price ON price."MatchId" = match."Id" AND price."CategoryId" = 1 + seat % 4;
            """);
        await app.DbAsync(async db =>
        {
            // Back past the layouts, whose versions cannot be deleted one by one, and to the version before this one.
            await db.GetService<IMigrator>().MigrateAsync(BeforeLayouts);
            await db.GetService<IMigrator>().MigrateAsync(Before);
        });
        return app;
    }

    private static Task RunAsync(TestApp app, string sql) => app.DbAsync(db => db.Database.ExecuteSqlRawAsync(sql));

    private static Task MigrateAsync(TestApp app) =>
        app.UseAsync(services => services.GetRequiredService<DatabaseInitializer>().MigrateAsync(CancellationToken.None));

    private static Task MigrateAsync(TestApp app, string target) => app.DbAsync(db => db.GetService<IMigrator>().MigrateAsync(target));

    private static Task<List<string>> ZonesAsync(TestApp app) => ReadAsync(app,
        """SELECT "TimeZone" AS "Value" FROM platform."Stadiums" UNION SELECT "TimeZone" FROM platform."Facilities" """);

    /// <summary>What a clock at the place shows, for everything that happens at one.</summary>
    private static Task<List<string>> ClocksAsync(TestApp app) => ReadAsync(app,
        """
        WITH pitch AS (
          SELECT pitch."Id", facility."TimeZone" FROM platform."Pitches" pitch JOIN platform."Facilities" facility ON facility."Id" = pitch."FacilityId")
        SELECT concat_ws(' ', 'match', match."Slug", match."KickoffAt" AT TIME ZONE "TimeZone", match."SalesOpenAt" AT TIME ZONE "TimeZone", match."SalesCloseAt" AT TIME ZONE "TimeZone") AS "Value"
        FROM platform."Matches" match JOIN platform."Stadiums" stadium ON stadium."Id" = match."StadiumId"
        UNION ALL SELECT concat_ws(' ', 'notice', booked."Id", booked."NoticePreviousStartsAt" AT TIME ZONE "TimeZone")
        FROM platform."TicketOrders" booked JOIN platform."Matches" match ON match."Id" = booked."MatchId" JOIN platform."Stadiums" stadium ON stadium."Id" = match."StadiumId"
        UNION ALL SELECT concat_ws(' ', 'booking', booking."Id", "StartsAt" AT TIME ZONE "TimeZone", "EndsAt" AT TIME ZONE "TimeZone", "NoticePreviousStartsAt" AT TIME ZONE "TimeZone")
        FROM platform."PitchBookings" booking JOIN pitch ON pitch."Id" = "PitchId"
        UNION ALL SELECT concat_ws(' ', 'line', "BookingId", "Position", line."StartsAt" AT TIME ZONE "TimeZone")
        FROM platform."PitchBookingLines" line JOIN platform."PitchBookings" booking ON booking."Id" = "BookingId" JOIN pitch ON pitch."Id" = "PitchId"
        UNION ALL SELECT concat_ws(' ', 'block', block."Id", "StartsAt" AT TIME ZONE "TimeZone", "EndsAt" AT TIME ZONE "TimeZone")
        FROM platform."PitchBlocks" block JOIN pitch ON pitch."Id" = "PitchId"
        UNION ALL SELECT concat_ws(' ', 'taken', taken."Id", "StartsAt" AT TIME ZONE "TimeZone", "EndsAt" AT TIME ZONE "TimeZone")
        FROM platform."PitchOccupancies" taken JOIN pitch ON pitch."Id" = "PitchId"
        """);

    /// <summary>Moments that belong to no place.</summary>
    private static Task<List<string>> MomentsAsync(TestApp app) => ReadAsync(app,
        """
        SELECT concat_ws(' ', "Id", "CreatedAt", "ConfirmedAt", "CancelledAt", "PaymentDueAt") AS "Value" FROM platform."TicketOrders"
        UNION ALL SELECT concat_ws(' ', "Id", "CreatedAt", "ConfirmedAt", "CancelledAt", "PaymentDueAt", "HoldExpiresAt") FROM platform."PitchBookings"
        UNION ALL SELECT concat_ws(' ', "Id", "CreatedAt", "SucceededAt", "RefundedAt", "DueAt") FROM platform."Payments"
        UNION ALL SELECT concat_ws(' ', "Id", "UsedAt") FROM platform."Tickets"
        """);

    private static Task<List<string>> TicketsAsync(TestApp app) => ReadAsync(app,
        """
        SELECT concat_ws(' ', ticket."Id", ticket."Code", ticket."Status", ticket."Seat", match."LayoutKey", match."LayoutVersion", claim."PriceMinor") AS "Value"
        FROM platform."Tickets" ticket JOIN platform."Matches" match ON match."Id" = ticket."MatchId"
        LEFT JOIN platform."SeatClaims" claim ON claim."MatchId" = ticket."MatchId" AND claim."Seat" = ticket."Seat" AND claim."OrderId" = ticket."OrderId"
        """);

    private static async Task<List<string>> ReadAsync(TestApp app, string sql) =>
        [.. (await app.DbAsync(db => db.Database.SqlQueryRaw<string>(sql).ToListAsync())).Order(StringComparer.Ordinal)];

    private static Task<Dictionary<string, (string Layout, int Seats, int Sold)>> MatchesAsync(TestApp app) => app.DbAsync(async db =>
        (await db.Database.SqlQueryRaw<MatchRow>(
            """
            SELECT "Slug", "LayoutKey", "SeatCount", (SELECT count(*)::int FROM platform."SeatClaims" WHERE "MatchId" = match."Id") AS "Sold"
            FROM platform."Matches" match
            """).ToListAsync()).ToDictionary(row => row.Slug, row => (row.LayoutKey, row.SeatCount, row.Sold)));

    private sealed record MatchRow(string Slug, string LayoutKey, int SeatCount, int Sold);
}
