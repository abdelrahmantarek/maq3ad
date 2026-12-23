using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage;

namespace Maq3ad.Platform.Api.Data;

/// <summary>Creates the database from the model, then applies every <see cref="ISchemaExtras"/>.</summary>
public sealed class DatabaseInitializer(
    PlatformDbContext db,
    IEnumerable<ISchemaExtras> extras,
    IEnumerable<IDevelopmentSeeder> seeders,
    IHostEnvironment environment,
    ILogger<DatabaseInitializer> logger)
{
    /// <summary>Creates what is missing. Existing tables are left alone; the extras run again.</summary>
    public async Task InitializeAsync(CancellationToken cancellationToken)
    {
        var creator = db.GetService<IRelationalDatabaseCreator>();
        if (!await creator.ExistsAsync(cancellationToken))
        {
            await creator.CreateAsync(cancellationToken);
        }

        var hash = ModelHash();
        if (!await HasTablesAsync(cancellationToken))
        {
            await creator.CreateTablesAsync(cancellationToken);
            await db.SchemaStates.AddAsync(new SchemaState { ModelHash = hash }, cancellationToken);
            await db.SaveChangesAsync(cancellationToken);
            logger.LogInformation("Created the tables of schema {Schema}", PlatformDbContext.Schema);
        }
        else if (!await IsCurrentAsync(cancellationToken))
        {
            throw new InvalidOperationException(
                "The database was created from an older model. In development run 'dotnet run -- db reset'.");
        }

        // Plain commands: EF would read the braces of a JSON or array literal as placeholders.
        await db.Database.OpenConnectionAsync(cancellationToken);
        try
        {
            foreach (var statement in extras.SelectMany(extra => extra.Statements))
            {
                await using var command = db.Database.GetDbConnection().CreateCommand();
                command.CommandText = statement;
                await command.ExecuteNonQueryAsync(cancellationToken);
            }
        }
        finally
        {
            await db.Database.CloseConnectionAsync();
        }
    }

    /// <summary>True when the tables exist and match the current model.</summary>
    public async Task<bool> IsCurrentAsync(CancellationToken cancellationToken)
    {
        var state = await db.SchemaStates.AsNoTracking().SingleOrDefaultAsync(cancellationToken);
        return state?.ModelHash == ModelHash();
    }

    /// <summary>Drops the platform's schema with everything in it. Development only.</summary>
    public async Task ResetAsync(CancellationToken cancellationToken)
    {
        RequireDevelopment("reset");
        if (await db.GetService<IRelationalDatabaseCreator>().ExistsAsync(cancellationToken))
        {
            await db.Database.ExecuteSqlRawAsync($"DROP SCHEMA IF EXISTS {PlatformDbContext.Schema} CASCADE", cancellationToken);
        }

        await InitializeAsync(cancellationToken);
    }

    /// <summary>Runs every <see cref="IDevelopmentSeeder"/> in order. Development only.</summary>
    public async Task SeedAsync(CancellationToken cancellationToken)
    {
        RequireDevelopment("seed");
        foreach (var seeder in seeders.OrderBy(seeder => seeder.Order))
        {
            await seeder.SeedAsync(cancellationToken);
            db.ChangeTracker.Clear();
            logger.LogInformation("Seeded {Seeder}", seeder.GetType().Name);
        }
    }

    private async Task<bool> HasTablesAsync(CancellationToken cancellationToken) =>
        await db.Database.SqlQuery<int>(
            $"""SELECT count(*)::int AS "Value" FROM information_schema.tables WHERE table_schema = {PlatformDbContext.Schema}""")
            .SingleAsync(cancellationToken) > 0;

    private string ModelHash() =>
        Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(db.Database.GenerateCreateScript())));

    private void RequireDevelopment(string command)
    {
        if (!environment.IsDevelopment())
        {
            throw new InvalidOperationException($"'db {command}' only runs in development.");
        }
    }
}
