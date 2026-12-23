using Microsoft.Extensions.Configuration;
using Npgsql;

namespace Maq3ad.Platform.Api.Tests.Harness;

/// <summary>
/// Throw-away databases on a real PostgreSQL server. The server is the one of
/// <c>ConnectionStrings:Platform</c>, taken from the environment or from the API project's
/// <c>appsettings.Local.json</c>; the database named there is never touched.
/// </summary>
internal static class TestDatabase
{
    private const string Prefix = "maq3ad_test_";

    private static readonly Lazy<string> Server = new(FindServer);

    public static string NewName() => $"{Prefix}{DateTimeOffset.UtcNow.ToUnixTimeSeconds()}_{Guid.NewGuid():N}"[..50];

    /// <summary>Connection string of a test database. Small pools: several suites share one server.</summary>
    public static string ConnectionTo(string database) => new NpgsqlConnectionStringBuilder(Server.Value)
    {
        Database = database,
        MaxPoolSize = 12,
        ConnectionIdleLifetime = 5,
        ConnectionPruningInterval = 2,
        Timeout = 60,
        IncludeErrorDetail = true,
    }.ConnectionString;

    public static Task CopyAsync(string template, string database) =>
        ExecuteAsync($"CREATE DATABASE \"{database}\" TEMPLATE \"{template}\" STRATEGY FILE_COPY");

    public static Task DropAsync(string database) => database.StartsWith(Prefix, StringComparison.Ordinal)
        ? ExecuteAsync($"DROP DATABASE IF EXISTS \"{database}\" WITH (FORCE)")
        : throw new InvalidOperationException($"'{database}' is not a test database.");

    /// <summary>Removes what a killed test run left behind.</summary>
    public static async Task DropAbandonedAsync()
    {
        var before = DateTimeOffset.UtcNow.AddHours(-2).ToUnixTimeSeconds();
        var abandoned = new List<string>();
        await using (var connection = new NpgsqlConnection(Maintenance()))
        {
            await connection.OpenAsync();
            await using var command = new NpgsqlCommand($"SELECT datname FROM pg_database WHERE datname LIKE '{Prefix}%'", connection);
            await using var reader = await command.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                var name = reader.GetString(0);
                if (long.TryParse(name[Prefix.Length..].Split('_')[0], out var createdAt) && createdAt < before)
                {
                    abandoned.Add(name);
                }
            }
        }

        foreach (var name in abandoned)
        {
            await DropAsync(name);
        }
    }

    private static async Task ExecuteAsync(string sql)
    {
        await using var connection = new NpgsqlConnection(Maintenance());
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand(sql, connection) { CommandTimeout = 120 };
        await command.ExecuteNonQueryAsync();
    }

    private static string Maintenance() => new NpgsqlConnectionStringBuilder(Server.Value)
    {
        Database = "postgres",
        Pooling = false,
        Timeout = 60,
    }.ConnectionString;

    private static string FindServer()
    {
        var directory = new DirectoryInfo(AppContext.BaseDirectory);
        while (directory is not null && !File.Exists(Path.Combine(directory.FullName, "Maq3ad.Platform.slnx")))
        {
            directory = directory.Parent;
        }

        var settings = new ConfigurationBuilder();
        if (directory is not null)
        {
            settings.AddJsonFile(
                Path.Combine(directory.FullName, "src", "Maq3ad.Platform.Api", "appsettings.Local.json"), optional: true);
        }

        return settings.AddEnvironmentVariables().Build().GetConnectionString("Platform")
            ?? throw new InvalidOperationException(
                "The tests need PostgreSQL. Set ConnectionStrings__Platform, or put ConnectionStrings:Platform in the API's appsettings.Local.json.");
    }
}
