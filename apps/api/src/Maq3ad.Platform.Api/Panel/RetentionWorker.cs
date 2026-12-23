using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Panel;

/// <summary>
/// Starts the retention job once a day. It looks every few minutes whether today's run was taken,
/// so a server that was down at the hour catches up, and of several servers only one runs it.
/// </summary>
public sealed class RetentionWorker(
    IServiceScopeFactory scopes,
    RetentionJob job,
    TimeProvider time,
    IOptions<RetentionOptions> retention,
    IOptions<WorkerOptions> workers,
    ILogger<RetentionWorker> logger) : PeriodicWorker(workers, logger)
{
    private const string SlotIndex = "UX_MaintenanceRuns_Slot";

    protected override TimeSpan Interval => TimeSpan.FromMinutes(10);

    protected override Task RunOnceAsync(CancellationToken cancellationToken) => RunIfDueAsync(cancellationToken);

    /// <summary>Runs the job when today's run is still open; null when it is not.</summary>
    internal async Task<RetentionReport?> RunIfDueAsync(CancellationToken cancellationToken)
    {
        if (!retention.Value.Enabled || !await TakeAsync(cancellationToken))
        {
            return null;
        }

        return await job.RunAsync(cancellationToken);
    }

    private async Task<bool> TakeAsync(CancellationToken cancellationToken)
    {
        var slot = RetentionRules.LatestSlot(time.Now(), retention.Value.RunAtHour);
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        if (await db.MaintenanceRuns.AnyAsync(run => run.Kind == MaintenanceKinds.RetentionDay && run.Slot >= slot, cancellationToken))
        {
            return false;
        }

        try
        {
            await MaintenanceLog.WriteAsync(db, time, MaintenanceKinds.RetentionDay, 1, cancellationToken, slot);
            return true;
        }
        catch (DbUpdateException exception) when (exception.IsUniqueViolation(SlotIndex))
        {
            return false;
        }
    }
}
