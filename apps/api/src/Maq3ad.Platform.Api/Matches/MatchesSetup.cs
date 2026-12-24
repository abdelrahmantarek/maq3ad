using Maq3ad.Platform.Api.Data;

namespace Maq3ad.Platform.Api.Matches;

internal static class MatchesSetup
{
    public static IServiceCollection AddMatches(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddSingleton<StadiumLayouts>();
        services.AddScoped<LayoutImport>();
        services.AddScoped<MatchesService>();
        services.AddScoped<MatchesPanelService>();
        services.AddScoped<MatchSalesService>();
        services.AddScoped<StadiumsPanelService>();
        services.AddScoped<IDevelopmentSeeder, MatchesSeeder>();
        return services;
    }
}
