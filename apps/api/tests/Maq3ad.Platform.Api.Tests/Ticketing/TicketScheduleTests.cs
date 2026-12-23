using Maq3ad.Platform.Api.Schedule;
using Maq3ad.Platform.Api.Tests.Harness;
using Maq3ad.Platform.Api.Ticketing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Ticketing;

/// <summary>What matches contribute to "my schedule".</summary>
public sealed class TicketScheduleTests(TicketingApp app) : IClassFixture<TicketingApp>
{
    [Fact]
    public async Task Baskets_and_orders_are_listed_with_their_status_and_deadline()
    {
        var guest = await app.GuestAsync();
        var (held, pending, confirmed) = (await app.MatchAsync(), await app.MatchAsync(), await app.MatchAsync());
        var hold = (await app.HoldAsync(guest, held, 1, 2)).Read<TicketHold>();
        var unpaid = await app.OrderAsync(guest, pending, 1);
        var paid = await app.BuyAsync(guest, confirmed, 1);
        await app.BuyAsync(await app.GuestAsync(), confirmed, 5);

        var items = (await ListAsync(guest)).ToDictionary(item => item.Status);

        Assert.Equal(3, items.Count);
        var (basket, order, ticket) = (items["held"], items["pendingPayment"], items["confirmed"]);
        Assert.Equal((2, hold.Pricing.TotalMinor, hold.ExpiresAt, ""), (basket.Quantity, basket.TotalMinor, TicketingApp.Sent(basket.DeadlineAt)!.Value, basket.Code));
        Assert.EndsWith("/seats", basket.Path);
        Assert.Equal((unpaid.Id, unpaid.Code, unpaid.PaymentDueAt), (order.Id, order.Code, TicketingApp.Sent(order.DeadlineAt)));
        Assert.Equal((paid.Id, null, $"/bookings/tickets/{paid.Id}"), (ticket.Id, ticket.DeadlineAt, ticket.Path));
        Assert.Equal(("match", "Africa/Cairo", TimeSpan.FromHours(2)), (ticket.Kind, ticket.TimeZone, ticket.EndsAt - ticket.StartsAt));
        Assert.Contains(" v ", ticket.Title.En);
    }

    [Fact]
    public async Task Status_follows_the_clock()
    {
        var guest = await app.GuestAsync();
        var paid = await app.BuyAsync(guest, await app.MatchAsync(kickoffIn: TimeSpan.FromHours(3)), 1);
        var unpaid = await app.OrderAsync(guest, await app.MatchAsync(), 1);
        app.Clock.Advance(TimeSpan.FromMinutes(6));

        Assert.Equal(["expired"], (await ListAsync(guest, new(["expired"]))).Select(item => item.Status));
        Assert.Empty(await ListAsync(guest, new(["pendingPayment"])));

        app.Clock.Advance(TimeSpan.FromHours(5));
        Assert.Equal("completed", (await FindAsync(guest, paid.Id))!.Status);
        Assert.Equal([paid.Id], (await ListAsync(guest, new(["completed"]))).Select(item => item.Id));
        Assert.Empty(await ListAsync(guest, new(["confirmed"])));
        Assert.Equal([unpaid.Id], (await ListAsync(guest, new(EndsAfter: app.Now))).Select(item => item.Id));
        Assert.Equal([paid.Id], (await ListAsync(guest, new(StartsBefore: app.Now))).Select(item => item.Id));
    }

    [Fact]
    public async Task Another_customers_booking_is_not_found()
    {
        var order = await app.BuyAsync(await app.GuestAsync(), await app.MatchAsync(), 1);

        Assert.Null(await FindAsync(await app.GuestAsync(), order.Id));
    }

    private Task<IReadOnlyList<ScheduleItem>> ListAsync(TestClient customer, ScheduleFilter? filter = null) =>
        app.UseAsync(services => Source(services).ListAsync(customer.UserId, filter ?? new(), CancellationToken.None));

    private Task<ScheduleItem?> FindAsync(TestClient customer, Guid id) =>
        app.UseAsync(services => Source(services).FindAsync(customer.UserId, id, CancellationToken.None));

    private static IScheduleSource Source(IServiceProvider services) =>
        services.GetServices<IScheduleSource>().Single(source => source.Kind == ScheduleKinds.Match);
}
