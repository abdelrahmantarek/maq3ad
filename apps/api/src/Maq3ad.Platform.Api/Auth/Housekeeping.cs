using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Auth;

/// <summary>
/// Deletes what no request can use any more: expired links and old request ids. Sessions and personal
/// data are not touched here, they follow the retention settings (AC-5).
/// </summary>
public sealed class Housekeeping(PlatformDbContext db, TimeProvider time)
{
    /// <summary>A client gives up on a request long before this; until then a repeat is recognised.</summary>
    private static readonly TimeSpan RequestMemory = TimeSpan.FromDays(7);

    /// <summary>A used link keeps answering "done" for a while to somebody who opens it twice.</summary>
    private static readonly TimeSpan LinkMemory = TimeSpan.FromDays(1);

    public async Task<int> RunAsync(CancellationToken cancellationToken)
    {
        var now = time.Now();
        var (links, requests) = (now - LinkMemory, now - RequestMemory);
        return await db.AccountTokens.Where(row => row.ExpiresAt < links).ExecuteDeleteAsync(cancellationToken)
            + await db.ClaimedRequests.Where(row => row.ClaimedAt < requests).ExecuteDeleteAsync(cancellationToken);
    }
}

internal sealed class HousekeepingWorker(
    IServiceScopeFactory scopes, IOptions<WorkerOptions> options, ILogger<HousekeepingWorker> logger)
    : PeriodicWorker(options, logger)
{
    protected override TimeSpan Interval { get; } = TimeSpan.FromHours(1);

    protected override async Task RunOnceAsync(CancellationToken cancellationToken)
    {
        await using var scope = scopes.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<Housekeeping>().RunAsync(cancellationToken);
    }
}
