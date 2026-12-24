using System.Data.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Schedule;
using Maq3ad.Platform.Api.Tests.Harness;
using Maq3ad.Platform.Api.Tests.Ticketing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Schedule;

/// <summary>Counts what the application asks the database.</summary>
public sealed class CountedApp() : TicketingApp(new TestAppSettings
{
    Services = services => services.AddSingleton<QueryCounter>().ConfigureDbContext<PlatformDbContext>(
        (provider, options) => options.AddInterceptors(provider.GetRequiredService<QueryCounter>())),
});

public sealed class QueryCounter : DbCommandInterceptor
{
    private int count;

    public int Count => Volatile.Read(ref count);

    public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(
        DbCommand command, CommandEventData eventData, InterceptionResult<DbDataReader> result, CancellationToken cancellationToken = default)
    {
        Interlocked.Increment(ref count);
        return base.ReaderExecutingAsync(command, eventData, result, cancellationToken);
    }
}

public sealed class ScheduleQueriesTests(CountedApp app) : IClassFixture<CountedApp>
{
    [Fact]
    public async Task A_longer_list_takes_no_more_queries()
    {
        var guest = await app.GuestAsync();
        var match = await app.MatchAsync();
        await app.BuyAsync(guest, match, 1);
        var one = await QueriesAsync(guest, 1);
        (await app.CancelAsync(guest, (await app.BuyAsync(guest, match, 2)).Id)).Expect(200);
        (await app.CancelAsync(guest, (await app.OrderAsync(guest, match, 3)).Id)).Expect(200);
        await app.BuyAsync(guest, await app.MatchAsync(), 1);

        Assert.InRange(one, 1, 12);
        Assert.Equal(one, await QueriesAsync(guest, 4));
    }

    private async Task<int> QueriesAsync(TestClient customer, int items)
    {
        var counter = app.Services.GetRequiredService<QueryCounter>();
        var before = counter.Count;
        Assert.Equal(items, (await customer.GetAsync("me/schedule?scope=all")).Read<SchedulePage>().Total);
        return counter.Count - before;
    }
}
