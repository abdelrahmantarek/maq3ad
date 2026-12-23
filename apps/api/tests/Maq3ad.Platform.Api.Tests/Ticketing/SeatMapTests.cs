using System.Net.Http.Headers;
using Maq3ad.Platform.Api.Tests.Harness;
using Maq3ad.Platform.Api.Ticketing;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Tests.Ticketing;

/// <summary>The seat bitmap that clients poll.</summary>
public sealed class SeatMapTests(TicketingApp app) : IClassFixture<TicketingApp>
{
    [Fact]
    public async Task The_bitmap_says_exactly_what_the_table_says()
    {
        var match = await app.MatchAsync();
        var (buyer, holder, late, reader) = (await app.GuestAsync(), await app.GuestAsync(), await app.GuestAsync(), await app.GuestAsync());
        (await app.HoldAsync(late, match, 100, 101)).Expect(200);
        app.Clock.Advance(TimeSpan.FromMinutes(11));
        await app.BuyAsync(buyer, match, 0, 7, 8, 55_667);
        (await app.HoldAsync(holder, match, 9, 63, 64)).Expect(200);
        await app.OrderAsync(holder, match, 9, 63);

        var view = await app.SeatsAsync(reader, match);

        Assert.Equal((55_668, 6_959), (view.State.SeatCount, view.Bits.Length));
        Assert.Equal((await app.LiveClaimsAsync(match)).Select(claim => claim.Seat), view.Taken());
        Assert.Equal([0, 7, 8, 9, 63, 55_667], view.Taken());
        Assert.Equal(await app.DbAsync(db => db.SeatRevisions.Where(row => row.MatchId == match).Select(row => row.Revision).SingleAsync()), view.State.Revision);
    }

    [Fact]
    public async Task A_customer_sees_their_own_seats_and_nobody_elses()
    {
        var match = await app.MatchAsync();
        var (guest, other) = (await app.GuestAsync(), await app.GuestAsync());
        await app.BuyAsync(guest, match, 1, 2);
        await app.OrderAsync(guest, match, 3);
        var hold = (await app.HoldAsync(guest, match, 5, 4)).Read<TicketHold>();

        var (mine, theirs, publicView) =
            (await app.SeatsAsync(guest, match), await app.SeatsAsync(other, match), await app.SeatsAsync(app.Visitor(), match));

        Assert.Equal([4, 5], mine.State.Mine.Held);
        Assert.Equal(hold.ExpiresAt, mine.State.Mine.HoldExpiresAt);
        Assert.Equal([1, 2, 3], mine.State.Mine.Booked);
        Assert.Equal([1, 2, 3], mine.Taken());
        Assert.Equal([1, 2, 3, 4, 5], theirs.Taken());
        Assert.Equal([1, 2, 3, 4, 5], publicView.Taken());
        Assert.Empty(theirs.State.Mine.Held.Concat(theirs.State.Mine.Booked));
        Assert.Null(publicView.State.Mine.HoldExpiresAt);
    }

    [Fact]
    public async Task Nothing_new_is_a_304_until_a_seat_changes_or_a_hold_runs_out()
    {
        var match = await app.MatchAsync();
        var (reader, buyer) = (await app.GuestAsync(), await app.GuestAsync());
        var tag = await TagAsync(reader, match);

        var same = await PollAsync(reader, match, tag);
        same.Expect(304);
        Assert.Empty(same.Bytes);
        Assert.Equal(tag, same.Message.Headers.ETag);
        Assert.True(same.Message.Headers.CacheControl!.Private);
        Assert.Contains("Cookie", same.Message.Headers.Vary);

        (await app.HoldAsync(buyer, match, 1)).Expect(200);
        var changed = await PollAsync(reader, match, tag);
        changed.Expect(200);
        var held = changed.Message.Headers.ETag!;
        (await PollAsync(reader, match, held)).Expect(304);

        // No row changes when the deadline passes, yet the answer does.
        app.Clock.Advance(TimeSpan.FromMinutes(11));
        (await PollAsync(reader, match, held)).Expect(200);

        // The answer of one customer is never good enough for another.
        (await PollAsync(buyer, match, await TagAsync(reader, match))).Expect(200);
    }

    [Fact]
    public async Task Repeating_a_hold_does_not_wake_the_others()
    {
        var match = await app.MatchAsync();
        var (reader, buyer) = (await app.GuestAsync(), await app.GuestAsync());
        (await app.HoldAsync(buyer, match, 1, 2)).Expect(200);
        var tag = await TagAsync(reader, match);

        (await app.HoldAsync(buyer, match, 2, 1)).Expect(200);

        (await PollAsync(reader, match, tag)).Expect(304);
    }

    [Fact]
    public async Task Categories_without_a_price_cannot_be_had()
    {
        var match = await app.MatchAsync(categories: [1]);

        var view = await app.SeatsAsync(app.Visitor(), match);

        Assert.Equal(7_512, view.State.SeatCount - view.Taken().Length);
        Assert.False(view.IsTaken(TicketingApp.FirstClass));
        Assert.True(view.IsTaken(0));
    }

    [Fact]
    public async Task An_unknown_match_has_no_seats() =>
        (await app.Visitor().GetAsync($"matches/{Guid.NewGuid()}/seats")).ExpectProblem(404, "not_found");

    private static async Task<EntityTagHeaderValue> TagAsync(TestClient reader, Guid match)
    {
        var answer = await reader.GetAsync($"matches/{match}/seats");
        answer.Expect(200);
        return answer.Message.Headers.ETag!;
    }

    private static Task<ApiResponse> PollAsync(TestClient reader, Guid match, EntityTagHeaderValue tag) =>
        reader.SendAsync(HttpMethod.Get, $"matches/{match}/seats", null, ("If-None-Match", tag.ToString()));
}
