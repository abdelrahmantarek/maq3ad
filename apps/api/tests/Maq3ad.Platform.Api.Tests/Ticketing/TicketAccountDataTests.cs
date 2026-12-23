using System.Text.Json;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Tests.Harness;
using Maq3ad.Platform.Api.Ticketing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Ticketing;

/// <summary>Export, erasure, merging and retention of ticket orders.</summary>
public sealed class TicketAccountDataTests(TicketingApp app) : IClassFixture<TicketingApp>
{
    [Fact]
    public async Task The_export_contains_what_is_stored_about_the_customer()
    {
        var guest = await app.GuestAsync();
        var match = await app.MatchAsync();
        var order = await app.BuyAsync(guest, match, 1);
        (await app.CancelAsync(guest, order.Id, reason: "Changed my mind")).Expect(200);
        (await app.HoldAsync(guest, match, 9)).Expect(200);

        var export = await app.UseAsync(services => services.GetRequiredService<AccountLifecycle>()
            .ExportAsync(guest.UserId, DataRequestChannels.Customer, CancellationToken.None));

        var section = JsonSerializer.Serialize(export.Value["ticketOrders"]);
        foreach (var expected in new[] { order.Code, "Mona Example", "201001234567", "Changed my mind", order.Tickets[0].Code, "\"HeldSeats\":[{" })
        {
            Assert.Contains(expected, section);
        }

        Assert.Null((await app.UseAsync(async services => (await services.GetRequiredService<AccountLifecycle>()
            .ExportAsync((await app.GuestAsync()).UserId, DataRequestChannels.Customer, CancellationToken.None)).Value))["ticketOrders"]);
    }

    /// <summary>
    /// Every kind of upcoming order at once: refunded inside the window, given back without a refund
    /// after it, closed when unpaid. What the preview promised is what happens.
    /// </summary>
    [Fact]
    public async Task Erasing_cancels_what_is_to_come_and_forgets_the_person()
    {
        const string name = "Zenobia Unmistakable";
        var guest = await app.GuestAsync();
        var (far, soon, past, held) = (
            await app.MatchAsync(), await app.MatchAsync(kickoffIn: TimeSpan.FromHours(40)),
            await app.MatchAsync(kickoffIn: TimeSpan.FromHours(2)), await app.MatchAsync());
        var played = await BuyAsAsync(guest, past, name, 1);
        app.Clock.Advance(TimeSpan.FromHours(5));
        var refundable = await BuyAsAsync(guest, far, name, 1, 2);
        var late = await BuyAsAsync(guest, soon, name, 3);
        (await app.HoldAsync(guest, far, 4)).Expect(200);
        var unpaid = (await app.PlaceAsync(guest, far, contact: Person(name))).Read<TicketOrderInfo>(201);
        (await app.HoldAsync(guest, held, 5)).Expect(200);

        var preview = await app.UseAsync(services => services.GetRequiredService<AccountLifecycle>()
            .PreviewErasureAsync(guest.UserId, CancellationToken.None));

        Assert.Equal(
            new Dictionary<Guid, long> { [refundable.Id] = 84_000, [late.Id] = 0, [unpaid.Id] = 0 },
            preview.Items.ToDictionary(item => item.Id, item => item.RefundMinor));
        Assert.All(preview.Items, item => Assert.Equal("match", item.Kind));

        await EraseAsync(guest.UserId, DataRequestChannels.Customer);

        Assert.Empty(await app.FindTextAsync(name));
        var orders = await app.DbAsync(db => db.TicketOrders.AsNoTracking().Include(order => order.Tickets)
            .Where(order => order.UserId == guest.UserId).ToDictionaryAsync(order => order.Id));
        Assert.Equal(("confirmed", null), (orders[played.Id].Status, orders[played.Id].RefundedMinor));
        Assert.Equal(("cancelled", 84_000L), (orders[refundable.Id].Status, orders[refundable.Id].RefundedMinor!.Value));
        Assert.Equal(("cancelled", 0L), (orders[late.Id].Status, orders[late.Id].RefundedMinor!.Value));
        Assert.Equal(("cancelled", null), (orders[unpaid.Id].Status, orders[unpaid.Id].RefundedMinor));
        Assert.All(orders.Values, order => Assert.Equal((null, null), (order.ContactName, order.ContactPhone)));
        Assert.All(orders[late.Id].Tickets, ticket => Assert.Equal("cancelled", ticket.Status));
        foreach (var match in new[] { far, soon, held })
        {
            Assert.Empty(await app.LiveClaimsAsync(match));
            Assert.Empty((await app.SeatsAsync(app.Visitor(), match)).Taken());
        }

        // The panel still shows the order, just without a person.
        var staff = await app.StaffAsync(StaffRoles.Staff);
        var row = (await staff.GetAsync($"ticket-orders/{late.Id}")).Json;
        Assert.Equal(JsonValueKind.Null, row.GetProperty("customer").ValueKind);
        (await staff.PostAsync($"ticket-orders/{late.Id}/reveal-phone")).ExpectProblem(404, "not_found");
    }

    [Fact]
    public async Task A_customer_who_is_inside_the_stadium_keeps_the_ticket_but_not_the_name()
    {
        var guest = await app.GuestAsync();
        var match = await app.MatchAsync(kickoffIn: TimeSpan.FromHours(1.5), salesCloseIn: TimeSpan.FromHours(1));
        var order = await app.BuyAsync(guest, match, 1);
        (await (await app.StaffAsync()).PostAsync("check-in", new { code = order.Tickets[0].Code, matchId = match })).Expect(200);

        await EraseAsync(guest.UserId, DataRequestChannels.Staff);

        var row = await app.DbAsync(db => db.TicketOrders.SingleAsync(entity => entity.Id == order.Id));
        Assert.Equal(("confirmed", null), (row.Status, row.ContactName));
        Assert.Single(await app.LiveClaimsAsync(match));
    }

    [Fact]
    public async Task Signing_in_brings_the_guests_seats_along()
    {
        var (guest, member) = (await app.GuestAsync(), await app.MemberAsync());
        var (both, onlyMember) = (await app.MatchAsync(), await app.MatchAsync());
        var order = await app.BuyAsync(guest, both, 1, 2);
        (await app.HoldAsync(guest, both, 3, 4)).Expect(200);
        (await app.HoldAsync(member, both, 10)).Expect(200);
        (await app.HoldAsync(member, onlyMember, 20)).Expect(200);
        var before = (await app.SeatsAsync(member, both)).State.Revision;

        await MergeAsync(guest, member);

        Assert.Equal(order.Id, (await app.FindAsync(member, order.Id)).Id);
        var seats = (await app.SeatsAsync(member, both)).State;
        Assert.True(seats.Revision > before);
        Assert.Equal([1, 2], seats.Mine.Booked);
        // The basket the visitor was filling when they signed in replaces the older one.
        Assert.Equal([3, 4], seats.Mine.Held);
        Assert.False((await app.SeatsAsync(app.Visitor(), both)).IsTaken(10));
        Assert.Equal([20], (await app.SeatsAsync(member, onlyMember)).State.Mine.Held);
        (await app.PlaceAsync(member, both)).Expect(201);
        Assert.False(await app.DbAsync(db => db.SeatClaims.AnyAsync(claim => claim.UserId == guest.UserId)));
    }

    [Fact]
    public async Task A_guests_empty_basket_does_not_cost_the_member_theirs()
    {
        var (guest, member) = (await app.GuestAsync(), await app.MemberAsync());
        var match = await app.MatchAsync();
        (await app.HoldAsync(guest, match, 1)).Expect(200);
        app.Clock.Advance(TimeSpan.FromMinutes(11));
        (await app.HoldAsync(member, match, 2)).Expect(200);

        await MergeAsync(guest, member);

        Assert.Equal([2], (await app.SeatsAsync(member, match)).State.Mine.Held);
        (await app.PlaceAsync(member, match)).Expect(201);
    }

    [Fact]
    public async Task Merging_cannot_be_used_to_exceed_the_limit()
    {
        var (guest, member) = (await app.GuestAsync(), await app.MemberAsync());
        var match = await app.MatchAsync();
        await app.BuyAsync(member, match, 1, 2, 3, 4);
        (await app.HoldAsync(guest, match, 11, 12, 13)).Expect(200);

        await MergeAsync(guest, member);

        (await app.PlaceAsync(member, match)).ExpectProblem(422, "too_many_seats");
        (await app.HoldAsync(member, match, 11, 12)).Expect(200);
        (await app.PlaceAsync(member, match)).Expect(201);
    }

    /// <summary>
    /// What a guest bought stays theirs when they sign in, even if the account then owns more than the
    /// limit. Nothing is taken away, and nothing more can be bought.
    /// </summary>
    [Fact]
    public async Task An_account_over_the_limit_after_merging_keeps_its_seats_and_buys_no_more()
    {
        var (guest, member) = (await app.GuestAsync(), await app.MemberAsync());
        var match = await app.MatchAsync();
        var own = await app.BuyAsync(member, match, 1, 2);
        var brought = await app.BuyAsync(guest, match, 11, 12, 13, 14);
        var unpaid = await app.OrderAsync(guest, match, 15, 16);
        (await app.HoldAsync(member, match, 20)).Expect(200);

        await MergeAsync(guest, member);

        Assert.Equal([1, 2, 11, 12, 13, 14, 15, 16], (await app.SeatsAsync(member, match)).State.Mine.Booked);
        foreach (var id in new[] { own.Id, brought.Id })
        {
            var order = await app.FindAsync(member, id);
            Assert.Equal(("confirmed", true), (order.Status, order.Tickets.All(ticket => ticket.Status == "valid")));
        }

        // Neither the basket from before nor a single new seat.
        AssertFull(await app.PlaceAsync(member, match), owned: 8);
        AssertFull(await app.HoldAsync(member, match, 21), owned: 8);
        // An order that was placed before signing in is not a new purchase: it can still be paid.
        (await app.PayAsync(member, unpaid)).Expect(200);
        AssertFull(await app.HoldAsync(member, match, 21), owned: 8);

        // Exactly at the limit is full as well; below it there is room again.
        (await app.CancelAsync(member, own.Id)).Expect(200);
        AssertFull(await app.HoldAsync(member, match, 21), owned: 6);
        (await app.CancelAsync(member, unpaid.Id)).Expect(200);
        (await app.HoldAsync(member, match, 21, 22)).Expect(200);
        (await app.PlaceAsync(member, match)).Expect(201);
        // Another match is not affected by any of this.
        (await app.HoldAsync(member, await app.MatchAsync(), 1, 2, 3, 4, 5, 6)).Expect(200);

        static void AssertFull(ApiResponse answer, int owned)
        {
            var problem = answer.ExpectProblem(422, "too_many_seats");
            Assert.Equal((6, owned), (problem.Params!["max"].GetInt32(), problem.Params["owned"].GetInt32()));
        }
    }

    [Fact]
    public async Task Old_contact_details_are_removed_whoever_they_belong_to()
    {
        var guest = await app.GuestAsync();
        var match = await app.MatchAsync(kickoffIn: TimeSpan.FromDays(3));
        var (paid, unpaid) = (await BuyAsAsync(guest, match, "Paid Person", 1), await app.OrderAsync(guest, match, 2));
        app.Clock.Advance(TimeSpan.FromDays(2));

        Assert.Equal(0, await StaleAsync(app.Now.AddDays(-3), app.Now.AddDays(-10)));
        await StaleAsync(app.Now.AddDays(-1), app.Now.AddDays(-10));
        Assert.Equal((null, "Paid Person"), (await NameAsync(unpaid.Id), await NameAsync(paid.Id)));

        app.Clock.Advance(TimeSpan.FromDays(12));
        await StaleAsync(app.Now.AddDays(-1), app.Now.AddDays(-10));
        Assert.Null(await NameAsync(paid.Id));
        Assert.Equal("confirmed", (await app.DbAsync(db => db.TicketOrders.SingleAsync(row => row.Id == paid.Id))).Status);
    }

    [Fact]
    public async Task The_customer_file_lists_orders_and_counts_bookings()
    {
        var guest = await app.GuestAsync();
        var match = await app.MatchAsync();
        var paid = await app.BuyAsync(guest, match, 1);
        await app.OrderAsync(guest, match, 2);
        app.Clock.Advance(TimeSpan.FromMinutes(6));
        var live = await app.OrderAsync(guest, match, 3);

        var (rows, activity) = await app.UseAsync(async services =>
        {
            var file = services.GetServices<ICustomerFileSource>().Single(source => source.Section == "ticketOrders");
            return (await file.ListAsync(guest.UserId, CancellationToken.None),
                await file.SummarizeAsync([guest.UserId, Guid.NewGuid()], CancellationToken.None));
        });

        var orders = rows.Cast<PanelTicketOrder>().ToList();
        Assert.Equal(["pendingPayment", "expired", "confirmed"], orders.Select(order => order.Status));
        Assert.Equal((live.Id, paid.Id), (orders[0].Id, orders[2].Id));
        Assert.All(orders, order => Assert.DoesNotContain("1001234567", order.Customer!.PhoneMasked));
        Assert.Equal((2, live.CreatedAt), (activity[guest.UserId].Bookings, TicketingApp.Sent(activity[guest.UserId].LastActivityAt)!.Value));
        Assert.Single(activity);
    }

    private static object Person(string name) => new { name, phone = "+201009998877" };

    private async Task<TicketOrderInfo> BuyAsAsync(TestClient customer, Guid match, string name, params int[] seats)
    {
        (await app.HoldAsync(customer, match, seats)).Expect(200);
        var order = (await app.PlaceAsync(customer, match, contact: Person(name))).Read<TicketOrderInfo>(201);
        (await app.PayAsync(customer, order)).Expect(200);
        return order;
    }

    private async Task EraseAsync(Guid userId, string channel) => Assert.False((await app.UseAsync(services =>
        services.GetRequiredService<AccountLifecycle>().EraseAsync(userId, channel, CancellationToken.None))).Failed);

    private async Task MergeAsync(TestClient guest, TestClient member) => Assert.False((await app.UseAsync(services =>
        services.GetRequiredService<AccountLifecycle>().MergeAsync(guest.UserId, member.UserId, CancellationToken.None))).Failed);

    private Task<int> StaleAsync(DateTimeOffset unpaidBefore, DateTimeOffset endedBefore) => app.UseAsync(services => services
        .GetServices<IAccountDataSource>().Single(source => source.Section == "ticketOrders")
        .EraseStaleAsync(new StaleCutoffs(unpaidBefore, endedBefore), CancellationToken.None));

    private Task<string?> NameAsync(Guid orderId) =>
        app.DbAsync(db => db.TicketOrders.Where(order => order.Id == orderId).Select(order => order.ContactName).SingleAsync());
}
