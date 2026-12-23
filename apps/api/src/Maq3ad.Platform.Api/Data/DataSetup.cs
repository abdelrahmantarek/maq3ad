using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Maq3ad.Platform.Api.Data;

public static class DataSetup
{
    public const string ConnectionName = "Platform";

    public static IServiceCollection AddData(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddSingleton(_ =>
        {
            var connection = configuration.GetConnectionString(ConnectionName);
            if (string.IsNullOrWhiteSpace(connection))
            {
                throw new InvalidOperationException(
                    $"No database is configured. Set ConnectionStrings__{ConnectionName} (or appsettings.Local.json in development).");
            }

            return new NpgsqlDataSourceBuilder(connection).Build();
        });
        services.AddDbContext<PlatformDbContext>((provider, options) => options
            .UseNpgsql(provider.GetRequiredService<NpgsqlDataSource>()));
        services.AddScoped<DatabaseInitializer>();
        services.AddScoped<IRequestLedger, RequestLedger>();
        services.AddScoped<Common.IConsoleCommand, DatabaseCommand>();
        return services;
    }
}
