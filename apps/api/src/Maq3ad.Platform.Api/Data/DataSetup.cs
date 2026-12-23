using Maq3ad.Platform.Api.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql;
using Npgsql.EntityFrameworkCore.PostgreSQL.Infrastructure;

namespace Maq3ad.Platform.Api.Data;

/// <summary>Section <c>ConnectionStrings</c>.</summary>
public sealed class DatabaseOptions
{
    public string Platform { get; set; } = "";

    internal static IEnumerable<string> Check(DatabaseOptions options, IHostEnvironment environment)
    {
        if (string.IsNullOrWhiteSpace(options.Platform))
        {
            yield return "ConnectionStrings:Platform is not set.";
        }
    }
}

public static class DataSetup
{
    public const string ConnectionName = "Platform";

    public static IServiceCollection AddData(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddCheckedOptions<DatabaseOptions>(configuration, "ConnectionStrings", DatabaseOptions.Check);
        services.AddSingleton(provider =>
        {
            var connection = configuration.GetConnectionString(ConnectionName);
            if (string.IsNullOrWhiteSpace(connection))
            {
                // The console commands run without the checks of a start.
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
        services.AddDbContext<PlatformDbContext>((provider, options) =>
            Configure(options.UseNpgsql(provider.GetRequiredService<NpgsqlDataSource>(), KeepHistoryInSchema)));
        services.AddScoped<DatabaseInitializer>();
        services.AddScoped<IRequestLedger, RequestLedger>();
        services.AddScoped<Common.IConsoleCommand, DatabaseCommand>();
        return services;
    }

    /// <summary>The list of applied migrations lives in the schema it describes, and is dropped with it.</summary>
    internal static void KeepHistoryInSchema(NpgsqlDbContextOptionsBuilder options) =>
        options.MigrationsHistoryTable(HistoryRepository.DefaultTableName, PlatformDbContext.Schema);

    /// <summary>Leaving Identity's unused tables out is intended, see <c>ConfigureAuth</c>.</summary>
    internal static DbContextOptionsBuilder Configure(DbContextOptionsBuilder options) =>
        options.ConfigureWarnings(warnings => warnings.Ignore(CoreEventId.MappedEntityTypeIgnoredWarning));
}

/// <summary>Lets <c>dotnet ef migrations add</c> read the model without settings or a database.</summary>
internal sealed class DesignTimeContext : IDesignTimeDbContextFactory<PlatformDbContext>
{
    public PlatformDbContext CreateDbContext(string[] args)
    {
        var options = new DbContextOptionsBuilder<PlatformDbContext>();
        DataSetup.Configure(options.UseNpgsql("Host=design-time", DataSetup.KeepHistoryInSchema));
        return new PlatformDbContext(options.Options);
    }
}
