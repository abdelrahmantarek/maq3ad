using Maq3ad.Platform.Api.Demo;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Matches;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage;

namespace Maq3ad.Platform.Api.Data;

/// <summary>Brings the database up to date with the migrations, and fills it with sample data.</summary>
public sealed class DatabaseInitializer(
    PlatformDbContext db,
    IEnumerable<IDevelopmentSeeder> seeders,
    LayoutImport layouts,
    IHostEnvironment environment,
    IDemoMode demo,
    ILogger<DatabaseInitializer> logger)
{
    private const string AddMigration =
        "The model has changes without a migration. In apps/api run 'dotnet ef migrations add <WhatChanged> "
        + "--project src/Maq3ad.Platform.Api --output-dir Data/Migrations', then 'db migrate'.";

    /// <summary>
    /// Creates the database if there is none, applies the migrations it lacks and adds the stadium layouts that
    /// come with the application, also when there was nothing to migrate.
    /// </summary>
    public async Task MigrateAsync(CancellationToken cancellationToken)
    {
        await ApplyMigrationsAsync(cancellationToken);
        if (await layouts.RunAsync(cancellationToken) is > 0 and var added)
        {
            logger.LogInformation("Added {Count} stadium layout(s)", added);
        }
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
        if (!environment.IsDevelopment())
        {
            throw new InvalidOperationException("'db reset' only runs in development.");
        }

        if (await db.GetService<IRelationalDatabaseCreator>().ExistsAsync(cancellationToken))
        {
            await db.Database.ExecuteSqlRawAsync($"DROP SCHEMA IF EXISTS {PlatformDbContext.Schema} CASCADE", cancellationToken);
        }

        await MigrateAsync(cancellationToken);
    }

    /// <summary>
    /// Applies the missing migrations and runs every <see cref="IDevelopmentSeeder"/> in order: all of them or, when one
    /// fails, none. In development it can be repeated and adds what is missing. A deployment is only filled in demo
    /// mode, and only while there is nothing to book: demo mode is on unless it is switched off, so a command that was
    /// started without the settings of the server must not add invented bookings to real ones.
    /// </summary>
    public async Task SeedAsync(CancellationToken cancellationToken)
    {
        var deployed = !environment.IsDevelopment();
        if (deployed && !demo.Enabled)
        {
            throw new InvalidOperationException(
                "'db seed' adds invented matches, pitches and bookings. Outside development it only runs in demo mode, and Demo:Enabled is false.");
        }

        await MigrateAsync(cancellationToken);
        var seeded = await db.InTransactionAsync(async token =>
        {
            if (deployed && await HasCatalogueAsync(token))
            {
                throw new InvalidOperationException(
                    "The database already has matches or pitches, so nothing was added. To renew the sample data, drop the schema "
                    + "first: see 'Sample data for a public demo' in apps/api/README.md.");
            }

            foreach (var seeder in seeders.OrderBy(seeder => seeder.Order))
            {
                await seeder.SeedAsync(token);
                db.ChangeTracker.Clear();
                logger.LogInformation("Seeded {Seeder}", seeder.GetType().Name);
            }

            return Result.Ok;
        }, cancellationToken);
        if (seeded.Failed)
        {
            throw new InvalidOperationException($"The sample data was refused: {seeded.Error.Code}.");
        }
    }

    private async Task ApplyMigrationsAsync(CancellationToken cancellationToken)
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

    private async Task<bool> HasCatalogueAsync(CancellationToken cancellationToken) =>
        await db.Teams.AnyAsync(cancellationToken)
        || await db.Competitions.AnyAsync(cancellationToken)
        || await db.Stadiums.AnyAsync(cancellationToken)
        || await db.Matches.AnyAsync(cancellationToken)
        || await db.Areas.AnyAsync(cancellationToken)
        || await db.Facilities.AnyAsync(cancellationToken)
        || await db.Pitches.AnyAsync(cancellationToken);

    private async Task<bool> HasTablesAsync(CancellationToken cancellationToken) =>
        await db.GetService<IRelationalDatabaseCreator>().ExistsAsync(cancellationToken)
        && await db.Database.SqlQuery<int>(
            $"""SELECT count(*)::int AS "Value" FROM information_schema.tables WHERE table_schema = {PlatformDbContext.Schema}""")
            .SingleAsync(cancellationToken) > 0;
}
