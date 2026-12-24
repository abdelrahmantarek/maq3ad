using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Tests.Harness;
using Maq3ad.Platform.Api.Ticketing;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Tests.Ticketing;

/// <summary>Holding seats: all or nothing, one deadline, and never two owners.</summary>
public sealed class HoldTests(TicketingApp app) : IClassFixture<TicketingApp>
{
    [Fact]
    public async Task A_hold_is_priced_by_the_server_and_lasts_ten_minutes()
    {
        var match = await app.MatchAsync();
        var guest = await app.GuestAsync();

        var hold = (await app.HoldAsync(guest, match, TicketingApp.FirstClass + 1, 0, 0)).Read<TicketHold>();

        Assert.Equal([0, TicketingApp.FirstClass + 1], hold.Seats.Select(line => line.Seat));
        Assert.Equal(new SeatLine(0, "101", 1, 1, 3, 40_000, 2_000, 42_000), hold.Seats[0]);
        Assert.Equal(new SeatLine(TicketingApp.FirstClass + 1, "105", 1, 2, 1, 120_000, 6_000, 126_000), hold.Seats[1]);
        Assert.Equal(new Pricing(160_000, 8_000, 168_000, "SAR"), hold.Pricing);
        Assert.InRange(hold.ExpiresAt - hold.ServerTime, TimeSpan.FromMinutes(9.9), TimeSpan.FromMinutes(10));
        Assert.Equal(await app.MatchRowAsync(match, row => row.KickoffAt.AddHours(-48)), hold.CancelDeadlineAt);
        Assert.True(hold.CancellableAfterPayment);
        var read = (await guest.GetAsync($"matches/{match}/hold")).Read<TicketHold>();
        Assert.Equal((hold.ExpiresAt, hold.Pricing), (read.ExpiresAt, read.Pricing));
    }

    [Fact]
    public async Task The_whole_list_is_replaced_and_the_deadline_stays()
    {
        var match = await app.MatchAsync();
        var guest = await app.GuestAsync();
        var first = (await app.HoldAsync(guest, match, 1, 2, 3)).Read<TicketHold>();
        app.Clock.Advance(TimeSpan.FromMinutes(4));

        var second = (await app.HoldAsync(guest, match, 3, 4)).Read<TicketHold>();
        var third = (await app.HoldAsync(guest, match, 7)).Read<TicketHold>();

        Assert.Equal([3, 4], second.Seats.Select(line => line.Seat));
        Assert.Equal([7], third.Seats.Select(line => line.Seat));
        Assert.Equal(first.ExpiresAt, second.ExpiresAt);
        Assert.Equal(first.ExpiresAt, third.ExpiresAt);
        Assert.Equal([7], (await app.LiveClaimsAsync(match)).Select(claim => claim.Seat));
    }

    [Fact]
    public async Task When_one_seat_is_gone_nothing_changes()
    {
        var match = await app.MatchAsync();
        var (guest, other) = (await app.GuestAsync(), await app.GuestAsync());
        (await app.HoldAsync(other, match, 11, 12)).Expect(200);
        (await app.HoldAsync(guest, match, 5)).Expect(200);

        var problem = (await app.HoldAsync(guest, match, 10, 11, 12)).ExpectProblem(409, "seats_unavailable");

        Assert.Equal([11, 12], problem.Params!["seats"].EnumerateArray().Select(seat => seat.GetInt32()));
        Assert.Equal([5], (await guest.GetAsync($"matches/{match}/hold")).Read<TicketHold>().Seats.Select(line => line.Seat));
        Assert.Equal([5, 11, 12], (await app.LiveClaimsAsync(match)).Select(claim => claim.Seat));
    }

    [Fact]
    public async Task A_hold_that_ran_out_frees_its_seats_at_once()
    {
        var match = await app.MatchAsync();
        var (guest, other) = (await app.GuestAsync(), await app.GuestAsync());
        (await app.HoldAsync(guest, match, 20, 21)).Expect(200);
        app.Clock.Advance(TimeSpan.FromMinutes(10.1));

        // No worker has run: whoever comes next can have the seat.
        (await guest.GetAsync($"matches/{match}/hold")).Expect(204);
        Assert.False((await app.SeatsAsync(other, match)).IsTaken(20));
        var taken = (await app.HoldAsync(other, match, 20)).Read<TicketHold>();

        Assert.InRange(taken.ExpiresAt - taken.ServerTime, TimeSpan.FromMinutes(9.9), TimeSpan.FromMinutes(10));
        (await app.HoldAsync(guest, match, 20)).ExpectProblem(409, "seats_unavailable");
        var renewed = (await app.HoldAsync(guest, match, 21)).Read<TicketHold>();
        Assert.InRange(renewed.ExpiresAt - renewed.ServerTime, TimeSpan.FromMinutes(9.9), TimeSpan.FromMinutes(10));
    }

    [Fact]
    public async Task The_worker_removes_what_ran_out_and_nothing_else()
    {
        var match = await app.MatchAsync();
        var (late, early) = (await app.GuestAsync(), await app.GuestAsync());
        (await app.HoldAsync(early, match, 30, 31)).Expect(200);
        app.Clock.Advance(TimeSpan.FromMinutes(6));
        (await app.HoldAsync(late, match, 32)).Expect(200);
        app.Clock.Advance(TimeSpan.FromMinutes(5));

        Assert.True(await app.ExpireAsync() >= 1);

        Assert.Equal([32], await app.DbAsync(db => db.SeatClaims.Where(claim => claim.MatchId == match).Select(claim => claim.Seat).ToListAsync()));
        // Who comes back within a day is told that the time ran out, not that there never was a hold.
        (await app.PlaceAsync(early, match)).ExpectProblem(409, "hold_expired");
        app.Clock.Advance(TimeSpan.FromHours(25));
        await app.ExpireAsync();
        (await app.PlaceAsync(early, match)).ExpectProblem(409, "hold_not_found");
    }

    [Fact]
    public async Task Releasing_is_repeatable_and_an_empty_list_releases_too()
    {
        var match = await app.MatchAsync();
        var guest = await app.GuestAsync();
        (await app.HoldAsync(guest, match, 1)).Expect(200);
        (await guest.DeleteAsync($"matches/{match}/hold")).Expect(204);
        (await guest.DeleteAsync($"matches/{match}/hold")).Expect(204);
        (await app.HoldAsync(guest, match, 2)).Expect(200);
        (await app.HoldAsync(guest, match)).Expect(204);

        Assert.Empty(await app.LiveClaimsAsync(match));
        (await guest.GetAsync($"matches/{match}/hold")).Expect(204);
    }

    [Fact]
    public async Task Six_seats_per_customer_ordered_ones_included()
    {
        var match = await app.MatchAsync();
        var guest = await app.GuestAsync();
        (await app.HoldAsync(guest, match, 0, 1, 2, 3, 4, 5, 6)).ExpectProblem(422, "too_many_seats");
        await app.BuyAsync(guest, match, 0, 1, 2, 3);

        var problem = (await app.HoldAsync(guest, match, 4, 5, 6)).ExpectProblem(422, "too_many_seats");

        Assert.Equal((6, 4), (problem.Params!["max"].GetInt32(), problem.Params["owned"].GetInt32()));
        Assert.Contains("6 seats", problem.Message);
        (await app.HoldAsync(guest, match, 4, 5)).Expect(200);
        (await app.HoldAsync(await app.GuestAsync(), match, 10, 11, 12, 13, 14, 15)).Expect(200);
    }

    [Theory]
    [InlineData(2, false, "sales_not_open")]
    [InlineData(-1, true, "sales_closed")]
    public async Task Only_while_on_sale(int opensInDays, bool paused, string code)
    {
        var match = await app.MatchAsync(salesOpenIn: TimeSpan.FromDays(opensInDays), paused: paused);

        (await app.HoldAsync(await app.GuestAsync(), match, 1)).ExpectProblem(409, code);
    }

    [Fact]
    public async Task Sales_end_on_time_and_a_live_hold_may_still_be_given_back()
    {
        var match = await app.MatchAsync(salesCloseIn: TimeSpan.FromMinutes(5));
        var guest = await app.GuestAsync();
        (await app.HoldAsync(guest, match, 1, 2)).Expect(200);
        app.Clock.Advance(TimeSpan.FromMinutes(6));

        (await app.HoldAsync(guest, match, 1)).ExpectProblem(409, "sales_closed");
        (await guest.DeleteAsync($"matches/{match}/hold")).Expect(204);
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(55_668)]
    [InlineData(31_668)]
    public async Task Seats_that_do_not_exist_or_are_not_sold_are_refused(int seat)
    {
        var match = await app.MatchAsync(categories: [1, 2, 3]);

        var problem = (await app.HoldAsync(await app.GuestAsync(), match, 0, seat)).ExpectProblem(400, "invalid_seat");

        Assert.Equal(seat, Assert.Single(problem.Params!["seats"].EnumerateArray()).GetInt32());
        Assert.Empty(await app.LiveClaimsAsync(match));
    }

    [Fact]
    public async Task Malformed_requests_and_unknown_matches()
    {
        var match = await app.MatchAsync();
        var guest = await app.GuestAsync();

        (await guest.PutAsync($"matches/{match}/hold", new { })).ExpectInvalid("seats", "required");
        (await app.HoldAsync(guest, Guid.NewGuid(), 1)).ExpectProblem(404, "not_found");
        (await guest.GetAsync($"matches/{Guid.NewGuid()}/hold")).ExpectProblem(404, "not_found");
        (await guest.DeleteAsync($"matches/{Guid.NewGuid()}/hold")).ExpectProblem(404, "not_found");
        (await app.HoldAsync(app.Visitor(), match, 1)).ExpectProblem(401, "unauthenticated");
    }

    [Fact]
    public async Task A_seat_keeps_the_price_it_was_shown_with()
    {
        var match = await app.MatchAsync();
        var guest = await app.GuestAsync();
        (await app.HoldAsync(guest, match, 0)).Expect(200);
        await app.DbAsync(db => db.Matches.Where(row => row.Id == match).SelectMany(row => row.Prices)
            .Where(price => price.CategoryId == 3).ExecuteUpdateAsync(set => set.SetProperty(price => price.PriceMinor, 50_000)));

        var hold = (await app.HoldAsync(guest, match, 0, 1)).Read<TicketHold>();

        Assert.Equal([40_000L, 50_000L], hold.Seats.Select(line => line.PriceMinor));
    }
}
