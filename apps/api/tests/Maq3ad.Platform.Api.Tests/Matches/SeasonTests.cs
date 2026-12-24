using System.Text.Json;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Matches;
using Maq3ad.Platform.Api.Tests.Harness;
using Maq3ad.Platform.Api.Ticketing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Matches;

/// <summary>The public catalogue, read from the development data; and that data itself.</summary>
public sealed class SeasonTests(SeededTestApp app) : IClassFixture<SeededTestApp>
{
    [Fact]
    public async Task The_season_shows_every_state_a_match_can_be_in()
    {
        var upcoming = await ListAsync("pageSize=50");
        var finished = await ListAsync("status=finished");

        Assert.Equal((12, 2), (upcoming.Total, finished.Total));
        Assert.Equal(upcoming.Items.Select(match => match.KickoffAt).Order(), upcoming.Items.Select(match => match.KickoffAt));
        Assert.Equal(10, upcoming.Items.Count(match => match.SalesStatus == "onSale"));
        var soldOut = Assert.Single((await ListAsync("status=soldOut")).Items);
        Assert.Equal((null, null), (soldOut.SeatsLeft, soldOut.FromTotalMinor));
        var scheduled = Assert.Single((await ListAsync("status=scheduled")).Items);
        Assert.True(scheduled.SalesOpenAt > app.Now);
        Assert.NotNull(scheduled.FromTotalMinor);
        Assert.Contains(upcoming.Items, match => match.KickoffAt < app.Now.AddHours(48) && match.SalesStatus == "onSale");
        Assert.All(upcoming.Items.Where(match => match.SalesStatus == "onSale"), match => Assert.InRange(match.SeatsLeft!.Value, 1, 55_668));
    }

    [Fact]
    public async Task Filters_combine_and_pages_add_up()
    {
        var teams = (await app.Visitor().GetAsync("teams")).Read<List<TeamInfo>>();
        var competitions = (await app.Visitor().GetAsync("competitions")).Read<List<CompetitionInfo>>();
        Assert.Equal((8, 2), (teams.Count, competitions.Count));
        var falcons = teams.Single(team => team.Slug == "oasis-falcons");
        var cup = competitions.Single(competition => competition.Slug == "silver-palm-cup");

        var both = await ListAsync($"teamId={falcons.Id}&competitionId={cup.Id}");
        Assert.Equal(3, both.Total);
        Assert.All(both.Items, match => Assert.True(match.Competition.Id == cup.Id && (match.Home.Id == falcons.Id || match.Away.Id == falcons.Id)));

        var (first, second) = (await ListAsync("pageSize=7"), await ListAsync("pageSize=7&page=2"));
        Assert.Equal((12, 7, 5), (first.Total, first.Items.Count, second.Items.Count));
        Assert.Equal(12, first.Items.Concat(second.Items).Select(match => match.Id).Distinct().Count());

        var match = first.Items[2];
        var day = ZonedTime.LocalDate(match.KickoffAt, ZonedTime.Zone("Asia/Riyadh"));
        Assert.Equal([match.Id], (await ListAsync($"from={day:yyyy-MM-dd}&to={day:yyyy-MM-dd}")).Items.Select(found => found.Id));
        (await app.Visitor().GetAsync("matches?status=soon")).ExpectInvalid("status");
        (await app.Visitor().GetAsync("matches?from=yesterday")).ExpectInvalid("from");
    }

    [Fact]
    public async Task The_coming_matches_are_in_three_cities_on_stadiums_of_different_shapes()
    {
        var upcoming = (await app.Visitor().GetAsync("matches?pageSize=50")).Json.GetProperty("items").EnumerateArray()
            .Select(match => match.GetProperty("stadium")).ToList();

        Assert.Equal(["Dammam", "Jeddah", "Riyadh"], upcoming.Select(stadium => stadium.GetProperty("city").GetProperty("en").GetString()!).Distinct().Order());
        Assert.All(upcoming, stadium => Assert.Equal("Asia/Riyadh", stadium.GetProperty("timeZone").GetString()));
        var shapes = new HashSet<string>();
        foreach (var slug in upcoming.Select(stadium => stadium.GetProperty("slug").GetString()!).Distinct())
        {
            var layout = await app.Visitor().GetAsync($"stadiums/{slug}/layout");
            shapes.Add(layout.Json.GetProperty("shape").GetRawText());
        }

        Assert.Equal(3, shapes.Count);
    }

    [Fact]
    public async Task A_match_shows_its_prices_policy_and_what_is_left()
    {
        var summary = (await ListAsync("status=onSale")).Items[0];

        var match = (await app.Visitor().GetAsync($"matches/{summary.Slug}")).Json;

        Assert.Equal(summary.Id, match.GetProperty("id").GetGuid());
        var categories = match.GetProperty("categories").EnumerateArray().ToList();
        Assert.Equal(4, categories.Count);
        Assert.All(categories, category => Assert.Equal(
            category.GetProperty("priceMinor").GetInt64() + category.GetProperty("feeMinor").GetInt64(), category.GetProperty("totalMinor").GetInt64()));
        Assert.Equal(summary.SeatsLeft, categories.Sum(category => category.GetProperty("seatsLeft").GetInt32()));
        var policy = match.GetProperty("policy");
        Assert.Equal((6, 10, 5, 48), (
            policy.GetProperty("maxSeatsPerCustomer").GetInt32(), policy.GetProperty("holdMinutes").GetInt32(),
            policy.GetProperty("paymentMinutes").GetInt32(), policy.GetProperty("cancelUntilHoursBefore").GetInt32()));
        Assert.Equal(summary.KickoffAt.AddHours(-48), match.GetProperty("cancelDeadlineAt").GetDateTimeOffset());
        (await app.Visitor().GetAsync("matches/no-such-match")).ExpectProblem(404, "not_found");
    }

    [Fact]
    public async Task The_layout_is_served_as_stored_and_cached_by_version()
    {
        var match = (await app.Visitor().GetAsync($"matches/{(await ListAsync("")).Items[0].Slug}")).Json;
        var version = match.GetProperty("layoutVersion").GetString();

        var layout = await app.Visitor().GetAsync($"stadiums/grand-oasis/layout?v={version}");

        layout.Expect(200);
        Assert.Equal(version, layout.Json.GetProperty("version").GetString());
        Assert.Equal(match.GetProperty("seatCount").GetInt32(), layout.Json.GetProperty("seatCount").GetInt32());
        Assert.Equal((true, 31_536_000d), (layout.Message.Headers.CacheControl!.Public, layout.Message.Headers.CacheControl.MaxAge!.Value.TotalSeconds));
        (await app.Visitor().SendAsync(HttpMethod.Get, "stadiums/grand-oasis/layout", null, ("If-None-Match", layout.Message.Headers.ETag!.ToString())))
            .Expect(304);
        (await app.Visitor().GetAsync("stadiums/elsewhere/layout")).ExpectProblem(404, "not_found");
    }

    [Fact]
    public async Task Counters_seat_maps_and_claims_agree_for_every_match()
    {
        var staff = await app.StaffAsync(StaffRoles.Staff);
        var matches = (await staff.GetAsync("matches?pageSize=50")).Json.GetProperty("items").EnumerateArray().ToList();
        Assert.Equal(14, matches.Count);
        var claims = await app.DbAsync(db => db.SeatClaims.GroupBy(claim => claim.MatchId)
            .Select(group => new { group.Key, Count = group.Count(), Revenue = group.Sum(claim => claim.PriceMinor + claim.FeeMinor), Last = group.Max(claim => claim.ClaimedAt) })
            .ToDictionaryAsync(group => group.Key));

        foreach (var match in matches)
        {
            var id = match.GetProperty("id").GetGuid();
            var state = (await app.Visitor().GetAsync($"matches/{id}/seats")).Read<SeatMapState>();
            var taken = Convert.FromBase64String(state.Taken).Sum(value => System.Numerics.BitOperations.PopCount(value));
            var expected = claims.GetValueOrDefault(id);
            Assert.Equal((expected?.Count ?? 0, expected?.Count ?? 0), (taken, match.GetProperty("sold").GetInt32()));
            Assert.Equal(expected?.Revenue ?? 0, match.GetProperty("revenueMinor").GetInt64());
            Assert.True(expected is null || expected.Last <= app.Now);
        }
    }

    [Fact]
    public async Task The_sample_member_has_a_booking_of_every_kind()
    {
        var orders = await app.DbAsync(db => db.TicketOrders.AsNoTracking().Include(order => order.Tickets).Include(order => order.Match)
            .Where(order => db.Users.Any(user => user.Id == order.UserId && user.Email == "member@maq3ad.test")).ToListAsync());

        Assert.Equal(4, orders.Count);
        Assert.Contains(orders, order => order.Match.KickoffAt < app.Now && order.Tickets.All(ticket => ticket.Status == TicketStatuses.Used));
        Assert.Contains(orders, order => order.Status == OrderStatuses.Confirmed && order.Match.KickoffAt > app.Now && order.Match.KickoffAt < app.Now.AddHours(48));
        Assert.Contains(orders, order => order.Status == OrderStatuses.Confirmed && order.Match.KickoffAt > app.Now.AddHours(48));
        Assert.Contains(orders, order => order.Status == OrderStatuses.Cancelled && order.RefundedMinor == order.TotalMinor);
        Assert.All(await app.DbAsync(db => db.TicketOrders.Select(order => order.ContactPhone).ToListAsync()), phone => Assert.StartsWith("+447700900", phone));
        var paid = await app.DbAsync(db => db.Payments.CountAsync(payment => db.TicketOrders.Any(order => order.Id == payment.SubjectId && order.TotalMinor == payment.AmountMinor)));
        Assert.Equal(await app.DbAsync(db => db.TicketOrders.CountAsync()), paid);
    }

    [Fact]
    public async Task Seeding_again_changes_nothing()
    {
        var before = await CountAsync();

        await app.UseAsync(services => services.GetRequiredService<DatabaseInitializer>().SeedAsync(CancellationToken.None));

        Assert.Equal(before, await CountAsync());
    }

    private Task<(int, int, long)> CountAsync() => app.DbAsync(async db =>
        (await db.Matches.CountAsync(), await db.TicketOrders.CountAsync(), await db.SeatClaims.LongCountAsync()));

    private async Task<Paged<MatchSummary>> ListAsync(string query) =>
        (await app.Visitor().GetAsync($"matches?{query}")).Read<Paged<MatchSummary>>();
}
