using Maq3ad.Platform.Api.Tests.Harness;
using Maq3ad.Platform.Api.Ticketing;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Tests.Ticketing;

/// <summary>What happens when customers want the same seats at the same moment.</summary>
public sealed class SeatRaceTests(TicketingApp app) : IClassFixture<TicketingApp>
{
    [Fact]
    public async Task Of_two_customers_exactly_one_gets_the_seat()
    {
        var match = await app.MatchAsync();
        TestClient[] guests = [await app.GuestAsync(), await app.GuestAsync()];
        for (var seat = 0; seat < 15; seat++)
        {
            var wanted = seat;
            var answers = await TestApp.RaceAsync(2, index => app.HoldAsync(guests[index], match, wanted));

            Assert.Single(answers, answer => answer.Status == 200);
            Assert.Single(answers, answer => answer.Status == 409).ExpectProblem(409, "seats_unavailable");
            foreach (var guest in guests)
            {
                (await guest.DeleteAsync($"matches/{match}/hold")).Expect(204);
            }
        }
    }

    [Fact]
    public async Task Of_two_customers_exactly_one_takes_over_a_seat_that_ran_out()
    {
        var match = await app.MatchAsync();
        (await app.HoldAsync(await app.GuestAsync(), match, 1, 2, 3)).Expect(200);
        app.Clock.Advance(TimeSpan.FromMinutes(11));
        var guests = new List<TestClient>();
        for (var i = 0; i < 8; i++)
        {
            guests.Add(await app.GuestAsync());
        }

        var answers = await TestApp.RaceAsync(guests.Count, index => app.HoldAsync(guests[index], match, 3, 2, 1));

        Assert.Single(answers, answer => answer.Status == 200);
        Assert.All(answers.Where(answer => answer.Status != 200), answer => answer.ExpectProblem(409, "seats_unavailable"));
        Assert.Single((await app.LiveClaimsAsync(match)).Select(claim => claim.UserId).Distinct());
    }

    /// <summary>
    /// Many customers grab overlapping groups from the same few rows, change their minds, order, pay
    /// and cancel, all at once. Whatever each of them was told has to be true at the end.
    /// </summary>
    [Fact]
    public async Task Overlapping_orders_never_give_a_seat_to_two_customers()
    {
        const int customers = 24;
        const int seats = 40;
        var match = await app.MatchAsync();
        var guests = new List<TestClient>();
        for (var i = 0; i < customers; i++)
        {
            guests.Add(await app.GuestAsync());
        }

        var owned = await TestApp.RaceAsync(customers, async index =>
        {
            var random = new Random(index);
            var mine = new List<TicketOrderInfo>();
            for (var round = 0; round < 6; round++)
            {
                var wanted = Enumerable.Range(random.Next(seats), random.Next(1, 5)).Select(seat => seat % seats).ToArray();
                random.Shuffle(wanted);
                var hold = await app.HoldAsync(guests[index], match, wanted);
                if (hold.Status is 409 or 422)
                {
                    continue;
                }

                hold.Expect(200);
                var order = (await app.PlaceAsync(guests[index], match)).Read<TicketOrderInfo>(201);
                Assert.Equal(wanted.Distinct().Order(), order.Seats.Select(line => line.Seat));
                (await app.PayAsync(guests[index], order)).Expect(200);
                if (random.Next(3) == 0)
                {
                    (await app.CancelAsync(guests[index], order.Id)).Expect(200);
                }
                else
                {
                    mine.Add(order);
                }
            }

            return mine;
        });

        var told = owned.SelectMany((orders, index) => orders.SelectMany(order => order.Seats.Select(line => (line.Seat, guests[index].UserId)))).ToList();
        Assert.True(told.Count > 0);
        Assert.Equal(told.Count, told.Select(pair => pair.Seat).Distinct().Count());
        var sold = (await app.LiveClaimsAsync(match)).Where(claim => claim.ExpiresAt == null).ToList();
        Assert.Equal(told.Order(), sold.Select(claim => (claim.Seat, claim.UserId!.Value)).Order());
        Assert.All(sold.GroupBy(claim => claim.UserId), group => Assert.InRange(group.Count(), 1, 6));

        // The tickets tell the same story as the claims.
        var tickets = await app.DbAsync(db => db.Tickets
            .Where(ticket => ticket.MatchId == match && ticket.Status == TicketStatuses.Valid)
            .Select(ticket => ticket.Seat).OrderBy(seat => seat).ToListAsync());
        Assert.Equal(sold.Select(claim => claim.Seat), tickets);
        Assert.Equal(sold.Select(claim => claim.Seat), (await app.SeatsAsync(app.Visitor(), match)).Taken());
    }

    [Fact]
    public async Task Two_tabs_cannot_exceed_the_limit_or_win_time()
    {
        var match = await app.MatchAsync();
        var guest = await app.GuestAsync();

        var answers = await TestApp.RaceAsync(6, index => app.HoldAsync(guest, match, [.. Enumerable.Range(index * 6, 5)]));

        Assert.All(answers, answer => answer.Expect(200));
        var claims = await app.LiveClaimsAsync(match);
        Assert.Equal(5, claims.Count);
        Assert.Single(claims.Select(claim => claim.ExpiresAt).Distinct());
        Assert.Single(answers.Select(answer => answer.Read<TicketHold>().ExpiresAt).Distinct());
    }

    [Fact]
    public async Task A_double_click_places_one_order()
    {
        var match = await app.MatchAsync();
        var guest = await app.GuestAsync();
        (await app.HoldAsync(guest, match, 1, 2)).Expect(200);
        var requestId = TestClient.NewRequestId();

        var answers = await TestApp.RaceAsync(5, _ => app.PlaceAsync(guest, match, requestId));

        Assert.Single(answers.Select(answer => answer.Read<TicketOrderInfo>(201).Id).Distinct());
        Assert.Equal(1, await app.DbAsync(db => db.TicketOrders.CountAsync(order => order.MatchId == match)));
    }

    /// <summary>One tab pays while the other one changes the basket: what is ordered is what the first one showed.</summary>
    [Fact]
    public async Task Ordering_while_the_basket_changes_never_orders_something_unseen()
    {
        var match = await app.MatchAsync();
        for (var i = 0; i < 12; i++)
        {
            var guest = await app.GuestAsync();
            var (first, second) = (i * 3, (i * 3) + 1);
            var seen = Summary.Of((await app.HoldAsync(guest, match, first, second)).Read<TicketHold>());

            var answers = await TestApp.RaceAsync(2, index => index == 0
                ? app.PlaceAsync(guest, match, seen)
                : app.HoldAsync(guest, match, first, second, second + 1));

            if (answers[0].Status == 201)
            {
                var order = answers[0].Read<TicketOrderInfo>(201);
                Assert.Equal(seen, Summary.Of(order), SameSummary);
            }
            else
            {
                answers[0].ExpectProblem(409, "hold_changed");
                Assert.Equal([first, second, second + 1], (await app.SeatsAsync(guest, match)).State.Mine.Held);
            }
        }
    }

    private static bool SameSummary(Summary one, Summary other) =>
        one.TotalMinor == other.TotalMinor && one.Seats.SequenceEqual(other.Seats);

    [Fact]
    public async Task Paying_and_cancelling_at_once_leaves_one_clear_outcome()
    {
        var match = await app.MatchAsync();
        for (var i = 0; i < 6; i++)
        {
            var guest = await app.GuestAsync();
            var order = await app.OrderAsync(guest, match, i);

            var answers = await TestApp.RaceAsync(2, index => index == 0 ? app.PayAsync(guest, order) : app.CancelAsync(guest, order.Id));

            // Cancelling is allowed before and after paying, so it always wins; the money never stays.
            answers[1].Expect(200);
            var after = await app.FindAsync(guest, order.Id);
            Assert.Equal("cancelled", after.Status);
            Assert.Equal(answers[0].Status == 200 ? "refunded" : "cancelled", after.Payment!.Status);
            Assert.Equal(answers[0].Status == 200 ? order.Pricing.TotalMinor : null, after.RefundedMinor);
        }

        Assert.Empty(await app.LiveClaimsAsync(match));
    }

    [Fact]
    public async Task Calling_a_match_off_while_people_book_leaves_no_seat_behind()
    {
        var match = await app.MatchAsync();
        var admin = await app.StaffAsync();
        var guests = new List<TestClient>();
        for (var i = 0; i < 10; i++)
        {
            guests.Add(await app.GuestAsync());
        }

        var answers = await TestApp.RaceAsync(guests.Count + 1, async index =>
        {
            if (index == guests.Count)
            {
                await Task.Delay(30);
                return await admin.PostAsync(
                    $"matches/{match}/cancel", new { reason = "Storm", version = 1, requestId = TestClient.NewRequestId() });
            }

            var hold = await app.HoldAsync(guests[index], match, index * 2, (index * 2) + 1);
            return hold.Status == 200 ? await app.PlaceAsync(guests[index], match) : hold;
        });

        answers[^1].Expect(200);
        Assert.All(answers[..^1], answer => Assert.Contains(answer.Status, new[] { 201, 409 }));
        Assert.Empty(await app.LiveClaimsAsync(match));
        Assert.False(await app.DbAsync(db => db.TicketOrders.AnyAsync(order => order.MatchId == match && order.Status != "cancelled")));
        Assert.False(await app.DbAsync(db => db.Payments.AnyAsync(payment =>
            db.TicketOrders.Any(order => order.MatchId == match && order.Id == payment.SubjectId)
            && payment.Status != "cancelled" && payment.Status != "refunded")));
    }
}
