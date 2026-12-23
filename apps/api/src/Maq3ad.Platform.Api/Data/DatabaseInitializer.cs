using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage;

namespace Maq3ad.Platform.Api.Data;

/// <summary>Brings the database up to date with the migrations, and fills it in development.</summary>
public sealed class DatabaseInitializer(
    PlatformDbContext db,
    IEnumerable<IDevelopmentSeeder> seeders,
    IHostEnvironment environment,
    ILogger<DatabaseInitializer> logger)
{
    private const string AddMigration =
        "The model has changes without a migration. In apps/api run 'dotnet ef migrations add <WhatChanged> "
        + "--project src/Maq3ad.Platform.Api --output-dir Data/Migrations', then 'db migrate'.";

    /// <summary>Creates the database if there is none and applies the migrations it lacks.</summary>
    public async Task MigrateAsync(CancellationToken cancellationToken)
    {
        if (db.Database.HasPendingModelChanges())
        {
            throw new InvalidOperationException(AddMigration);
        }

        var pending = (await db.Database.GetPendingMigrationsAsync(cancellationToken)).ToList();
        if (pending.Count == 0)
        {
            logger.LogInformation("The database is up to date");
            return;
        }

        if (!(await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Any() && await HasTablesAsync(cancellationToken))
        {
            throw new InvalidOperationException(
                "The tables were created before there were migrations. In development run 'db reset'.");
        }

        await db.Database.MigrateAsync(cancellationToken);
        logger.LogInformation("Applied {Count} migration(s), up to {Migration}", pending.Count, pending[^1]);
    }

    /// <summary>Why the application cannot work with this database, or null when it can.</summary>
    public async Task<string?> FindProblemAsync(CancellationToken cancellationToken)
    {
        // A test keeps this from being released; during development it is worth saying at once.
        if (environment.IsDevelopment() && db.Database.HasPendingModelChanges())
        {
            return AddMigration;
        }

        // Migrations this version does not know are fine: a newer one is being rolled out.
        var pending = (await db.Database.GetPendingMigrationsAsync(cancellationToken)).Count();
        return pending == 0 ? null : $"The database lacks {pending} migration(s); run 'db migrate'.";
    }

    /// <summary>Drops the platform's schema with everything in it and creates it again. Development only.</summary>
    public async Task ResetAsync(CancellationToken cancellationToken)
    {
        RequireDevelopment("reset");
        if (await db.GetService<IRelationalDatabaseCreator>().ExistsAsync(cancellationToken))
        {
            await db.Database.ExecuteSqlRawAsync($"DROP SCHEMA IF EXISTS {PlatformDbContext.Schema} CASCADE", cancellationToken);
        }

        await MigrateAsync(cancellationToken);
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
        await db.GetService<IRelationalDatabaseCreator>().ExistsAsync(cancellationToken)
        && await db.Database.SqlQuery<int>(
            $"""SELECT count(*)::int AS "Value" FROM information_schema.tables WHERE table_schema = {PlatformDbContext.Schema}""")
            .SingleAsync(cancellationToken) > 0;

    private void RequireDevelopment(string command)
    {
        if (!environment.IsDevelopment())
        {
            throw new InvalidOperationException($"'db {command}' only runs in development.");
        }
    }
}
