using Maq3ad.Platform.Api.Common;
using Microsoft.Extensions.Configuration.EnvironmentVariables;
using Microsoft.Extensions.Configuration.Json;

namespace Maq3ad.Platform.Api.Dev;

internal static class DevSetup
{
    /// <summary>
    /// Reads <c>appsettings.Local.json</c> (never committed) in development: below environment
    /// variables and command-line arguments, above the committed files.
    /// </summary>
    public static void AddLocalSettings(this WebApplicationBuilder builder)
    {
        if (!builder.Environment.IsDevelopment())
        {
            return;
        }

        var sources = builder.Configuration.Sources;
        var local = new JsonConfigurationSource { Path = "appsettings.Local.json", Optional = true, ReloadOnChange = false };
        local.ResolveFileProvider();
        var lastFile = sources.ToList().FindLastIndex(source => source is JsonConfigurationSource);
        sources.Insert(lastFile + 1, local);
    }

    /// <summary>The system clock, or in development one that <c>/api/dev/clock</c> can move.</summary>
    public static IServiceCollection AddClock(this IServiceCollection services, IHostEnvironment environment)
    {
        if (!environment.IsDevelopment())
        {
            return services.AddSingleton(TimeProvider.System);
        }

        services.AddSingleton<ShiftableTimeProvider>();
        return services.AddSingleton<TimeProvider>(provider => provider.GetRequiredService<ShiftableTimeProvider>());
    }
}
