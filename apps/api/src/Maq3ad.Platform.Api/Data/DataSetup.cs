using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Maq3ad.Platform.Api.Data;

public static class DataSetup
{
    public const string ConnectionName = "Platform";

    public static IServiceCollection AddData(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddSingleton(provider =>
        {
            var connection = configuration.GetConnectionString(ConnectionName);
            if (string.IsNullOrWhiteSpace(connection))
            {
                throw new InvalidOperationException(
                    $"No database is configured. Set ConnectionStrings__{ConnectionName} (or appsettings.Local.json in development).");
            }

            var builder = new NpgsqlDataSourceBuilder(connection);
            if (!provider.GetRequiredService<IHostEnvironment>().IsDevelopment())
            {
                // The detail of a refused duplicate is the value itself, such as an e-mail address, and
                // it would end up in the log (G-3). No connection string may switch that on.
                builder.ConnectionStringBuilder.IncludeErrorDetail = false;
                builder.ConnectionStringBuilder.LogParameters = false;
            }

            return builder.Build();
        });
        services.AddDbContext<PlatformDbContext>((provider, options) => options
            .UseNpgsql(provider.GetRequiredService<NpgsqlDataSource>()));
        services.AddScoped<DatabaseInitializer>();
        services.AddScoped<IRequestLedger, RequestLedger>();
        services.AddScoped<Common.IConsoleCommand, DatabaseCommand>();
        return services;
    }
}
