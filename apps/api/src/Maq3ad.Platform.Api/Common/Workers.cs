using Maq3ad.Platform.Api.Http;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Common;

/// <summary>Section <c>Workers</c>.</summary>
public sealed class WorkerOptions
{
    public const string Section = "Workers";

    /// <summary>Tests switch the background workers off and run the work themselves.</summary>
    public bool Enabled { get; set; } = true;

    /// <summary>Seconds between two runs of the expiry worker.</summary>
    public int ExpirySeconds { get; set; } = 15;

    internal static IEnumerable<string> Check(WorkerOptions options, IHostEnvironment environment)
    {
        if (options.ExpirySeconds is < 1 or > 300)
        {
            yield return "Workers:ExpirySeconds must be between 1 and 300.";
        }
    }
}

/// <summary>
/// Runs work again and again while the application is up. A failed run is logged and the next one
/// still happens. Does nothing when <c>Workers:Enabled</c> is false.
/// </summary>
public abstract class PeriodicWorker(IOptions<WorkerOptions> options, ILogger logger) : BackgroundService
{
    protected abstract TimeSpan Interval { get; }

    protected abstract Task RunOnceAsync(CancellationToken cancellationToken);

    protected sealed override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!options.Value.Enabled)
        {
            return;
        }

        using var timer = new PeriodicTimer(Interval);
        while (await WaitAsync(timer, stoppingToken))
        {
            try
            {
                await RunOnceAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
            catch (Exception exception)
            {
                logger.LogError(exception, "{Worker} failed; it runs again in {Interval}", GetType().Name, Interval);
            }
        }
    }

    private static async Task<bool> WaitAsync(PeriodicTimer timer, CancellationToken stoppingToken)
    {
        try
        {
            return await timer.WaitForNextTickAsync(stoppingToken);
        }
        catch (OperationCanceledException)
        {
            return false;
        }
    }
}

/// <summary>Runs every <see cref="IExpiring"/> once.</summary>
public sealed class ExpiryRunner(IServiceScopeFactory scopes, TimeProvider time, ILogger<ExpiryRunner> logger)
{
    public async Task<int> RunAsync(CancellationToken cancellationToken)
    {
        int count;
        await using (var scope = scopes.CreateAsyncScope())
        {
            count = scope.ServiceProvider.GetServices<IExpiring>().Count();
        }

        var released = 0;
        for (var index = 0; index < count; index++)
        {
            await using var scope = scopes.CreateAsyncScope();
            var expiring = scope.ServiceProvider.GetServices<IExpiring>().ElementAt(index);
            try
            {
                released += await expiring.ExpireAsync(time.Now(), cancellationToken);
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                // One domain's trouble must not keep the others' holds alive.
                logger.LogError(exception, "{Expiring} failed", expiring.GetType().Name);
            }
        }

        return released;
    }
}

internal sealed class ExpiryWorker(ExpiryRunner runner, IOptions<WorkerOptions> options, ILogger<ExpiryWorker> logger)
    : PeriodicWorker(options, logger)
{
    protected override TimeSpan Interval { get; } = TimeSpan.FromSeconds(options.Value.ExpirySeconds);

    protected override Task RunOnceAsync(CancellationToken cancellationToken) => runner.RunAsync(cancellationToken);
}

internal static class WorkersSetup
{
    public static IServiceCollection AddWorkers(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddCheckedOptions<WorkerOptions>(configuration, WorkerOptions.Section, WorkerOptions.Check);
        services.AddSingleton<ExpiryRunner>();
        services.AddHostedService<ExpiryWorker>();
        return services;
    }
}
