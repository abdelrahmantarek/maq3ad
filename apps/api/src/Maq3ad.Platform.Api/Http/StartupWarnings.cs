namespace Maq3ad.Platform.Api.Http;

public static class StartupWarnings
{
    /// <summary>
    /// Says once, when the application starts, that something works but probably not as intended. Return null when all
    /// is well. For what must not start at all use <see cref="CheckedOptions"/>; those checks have passed by then.
    /// </summary>
    public static IServiceCollection AddStartupWarning(this IServiceCollection services, Func<IServiceProvider, string?> find) =>
        services.AddSingleton<IHostedService>(provider => new Warning(provider, find));

    /// <summary>Looks when it is started and not before: reading a setting earlier would hide what else is missing.</summary>
    private sealed class Warning(IServiceProvider services, Func<IServiceProvider, string?> find) : IHostedService
    {
        public Task StartAsync(CancellationToken cancellationToken)
        {
            if (find(services) is { } warning)
            {
                services.GetRequiredService<ILoggerFactory>().CreateLogger(typeof(StartupWarnings).FullName!).LogWarning("{Warning}", warning);
            }

            return Task.CompletedTask;
        }

        public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;
    }
}
