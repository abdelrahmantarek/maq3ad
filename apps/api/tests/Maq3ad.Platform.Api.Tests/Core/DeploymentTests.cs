using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Http;
using Maq3ad.Platform.Api.Payments;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Tests.Core;

/// <summary>What a deployment must configure, and the database commands.</summary>
public sealed class DeploymentTests(SeededTestApp app) : IClassFixture<SeededTestApp>
{
    [Theory]
    [InlineData("Platform:SiteUrl", "", "Platform:SiteUrl")]
    [InlineData("Platform:SiteUrl", "http://site.example", "https")]
    [InlineData("Api:AllowedOrigins:0", "site.example", "Api:AllowedOrigins")]
    [InlineData("Legal:DataRegion", "", "Legal:DataRegion")]
    [InlineData("Legal:TermsVersion", "", "Legal:TermsVersion")]
    [InlineData("Api:Surfaces:0", "dev", "only allowed in development")]
    [InlineData("RateLimits:Enabled", "false", "RateLimits:Enabled")]
    public async Task A_deployment_that_lacks_a_setting_does_not_start(string key, string value, string complaint)
    {
        var failure = await Assert.ThrowsAnyAsync<Exception>(async () =>
        {
            await using var live = await TestApp.StartAsync(settings =>
            {
                settings.Environment = "Production";
                settings.Values[key] = value;
            });
            await live.Visitor().GetAsync("/api/health");
        });

        Assert.Contains(complaint, failure.ToString());
    }

    [Fact]
    public async Task Everything_that_is_missing_is_named_at_once()
    {
        string[] missing =
        [
            "ConnectionStrings:Platform", "Api:AllowedOrigins:0", "Platform:SiteUrl", "Legal:DataRegion", "Panel:TwoFactorKey", "Ticketing:SigningKey",
        ];
        var failure = await Assert.ThrowsAnyAsync<Exception>(async () =>
        {
            await using var live = await TestApp.StartAsync(settings =>
            {
                settings.Environment = "Production";
                Array.ForEach(missing, key => settings.Values[key] = "");
            });
            await live.Visitor().GetAsync("/api/health");
        });

        Assert.All(missing, key => Assert.Contains(key.Replace(":0", ""), failure.ToString()));
    }

    [Theory]
    [InlineData(null, false)]
    [InlineData("short", false)]
    [InlineData("change-me-change-me-change-me-change-me", false)]
    [InlineData("only-for-development-0123456789-0123456789", false)]
    [InlineData("q8Zr1mVx0sTt5nYb3kLp7wQd9uHe2gJa", true)]
    public void Secrets_must_be_real_outside_development(string? value, bool accepted)
    {
        Assert.Equal(accepted, CheckedOptions.SecretProblem("Tickets:Key", value, new FakeEnvironment("Production")) is null);
        Assert.Null(CheckedOptions.SecretProblem("Tickets:Key", value, new FakeEnvironment("Development")));
    }

    [Fact]
    public async Task Migrating_and_seeding_twice_changes_nothing()
    {
        var before = await app.DbAsync(db => db.Users.CountAsync());

        await app.UseAsync(async services =>
        {
            var initializer = services.GetRequiredService<DatabaseInitializer>();
            await initializer.MigrateAsync(CancellationToken.None);
            await initializer.SeedAsync(CancellationToken.None);
        });

        Assert.Equal(before, await app.DbAsync(db => db.Users.CountAsync()));
        Assert.True(await app.DbAsync(db => db.Users.AnyAsync(user => user.Email == "member@maq3ad.test")));
    }

    /// <summary>
    /// When this fails, the model was changed without a migration:
    /// <c>dotnet ef migrations add WhatChanged --project src/Maq3ad.Platform.Api --output-dir Data/Migrations</c>.
    /// </summary>
    [Fact]
    public async Task Every_change_of_the_model_has_a_migration() =>
        Assert.False(
            await app.DbAsync(db => Task.FromResult(db.Database.HasPendingModelChanges())),
            "The model has changes without a migration, see the comment of this test.");

    [Fact]
    public async Task A_database_that_lacks_a_migration_is_not_ready()
    {
        await using var live = await TestApp.StartAsync(settings => settings.Environment = "Production");
        (await live.Visitor().GetAsync("/api/health/ready")).Expect(200);

        // A newer version has already migrated the database: the old one keeps working during the rollout.
        await live.DbAsync(db => db.Database.ExecuteSqlRawAsync(
            """INSERT INTO platform."__EFMigrationsHistory" ("MigrationId", "ProductVersion") VALUES ('99990101000000_Later', '11')"""));
        live.Clock.Advance(Readiness.Fresh);
        (await live.Visitor().GetAsync("/api/health/ready")).Expect(200);

        await live.DbAsync(db => db.Database.ExecuteSqlRawAsync("""DELETE FROM platform."__EFMigrationsHistory" """));
        // The database is not asked with every request; what was true a moment ago is the answer for a few seconds.
        (await live.Visitor().GetAsync("/api/health/ready")).Expect(200);
        live.Clock.Advance(Readiness.Fresh);
        (await live.Visitor().GetAsync("/api/health/ready")).ExpectProblem(503, "unavailable");
        // Tables without a history are never migrated over.
        var refused = await Assert.ThrowsAsync<InvalidOperationException>(() => live.UseAsync(services =>
            services.GetRequiredService<DatabaseInitializer>().MigrateAsync(CancellationToken.None)));
        Assert.Contains("before there were migrations", refused.Message);
    }

    [Fact]
    public async Task The_first_migration_can_be_undone_and_applied_again()
    {
        await using var own = await TestApp.StartAsync(_ => { });

        await own.DbAsync(async db =>
        {
            var migrator = db.GetService<IMigrator>();
            await migrator.MigrateAsync(Migration.InitialDatabase);
            Assert.Empty(await db.Database.GetAppliedMigrationsAsync());
            await migrator.MigrateAsync();
            Assert.Empty(await db.Database.GetPendingMigrationsAsync());
        });
    }

    /// <summary>One booking never shows two currencies: payments from before the change follow it, amounts untouched.</summary>
    [Fact]
    public async Task Payments_from_before_the_riyal_are_read_in_riyals()
    {
        await using var own = await TestApp.StartAsync(_ => { });
        var (before, after) = ("20261223210041_AddStaffTemporaryPasswords", "20261224014413_PaymentsInSaudiRiyals");

        await own.DbAsync(async db =>
        {
            await db.GetService<IMigrator>().MigrateAsync(before);
            db.Payments.AddRange(OldPayment(PaymentStatuses.Succeeded, 78_750), OldPayment(PaymentStatuses.Refunded, 31_505));
            await db.SaveChangesAsync();
        });
        Assert.Equal([("EGP", 78_750, 0), ("EGP", 31_505, 0)], await PaymentsAsync());

        await MigrateAsync(after);
        Assert.Equal([("SAR", 78_750, 0), ("SAR", 31_505, 0)], await PaymentsAsync());

        await MigrateAsync(before);
        Assert.Equal([("EGP", 78_750, 0), ("EGP", 31_505, 0)], await PaymentsAsync());

        Task MigrateAsync(string target) => own.DbAsync(db => db.GetService<IMigrator>().MigrateAsync(target));

        Task<List<(string, long, int)>> PaymentsAsync() => own.DbAsync(async db =>
            (await db.Payments.AsNoTracking().OrderByDescending(row => row.AmountMinor).ToListAsync())
                .ConvertAll(row => (row.ToInfo().Currency, row.AmountMinor, row.Version)));

        Payment OldPayment(string status, long amountMinor) => new()
        {
            Id = Guid.CreateVersion7(), Provider = PaymentProviders.Demo, SubjectKind = PaymentSubjectKinds.Pitch, SubjectId = Guid.NewGuid(), Status = status,
            AmountMinor = amountMinor, Currency = "EGP", CreatedAt = own.Clock.GetUtcNow(),
        };
    }

    [Fact]
    public async Task Without_known_proxies_a_deployment_says_what_that_means()
    {
        foreach (var (proxy, warns) in new[] { ((string?)null, true), ("10.0.0.0/8", false) })
        {
            var log = new LogCollector();
            await using var live = await TestApp.StartAsync(settings =>
            {
                settings.Environment = "Production";
                if (proxy is not null)
                {
                    settings.Values["Api:TrustedProxies:0"] = proxy;
                }

                settings.Services = services => services.AddSingleton<ILoggerProvider>(log);
            });
            (await live.Visitor().GetAsync("/api/health")).Expect(200);

            Assert.Equal(warns, log.Lines.Any(line => line.Contains("Api:TrustedProxies is empty")));
        }
    }

    [Fact]
    public async Task Real_customers_without_a_mail_provider_are_a_warning_at_the_start()
    {
        foreach (var (demo, warnings) in new[] { ("false", 1), ("true", 0) })
        {
            var log = new LogCollector();
            await using var live = await TestApp.StartAsync(settings =>
            {
                settings.Environment = "Production";
                settings.Values["Demo:Enabled"] = demo;
                settings.Services = services => services.AddSingleton<ILoggerProvider>(log);
            });
            (await live.Visitor().GetAsync("/api/health")).Expect(200);

            Assert.Equal(warnings, log.Lines.Count(line => line.Contains("no e-mail provider is connected")));
        }
    }

    /// <summary>What the model cannot say, and no generated migration would bring back.</summary>
    [Fact]
    public async Task The_migrations_contain_the_protections()
    {
        var rules = await app.DbAsync(db => db.Database.SqlQuery<string>(
            $"""
            SELECT conname::text AS "Value" FROM pg_constraint WHERE contype = 'x' AND connamespace = 'platform'::regnamespace
            UNION ALL
            SELECT tgname::text FROM pg_trigger WHERE NOT tgisinternal AND tgrelid::regclass::text LIKE 'platform.%'
            """).ToListAsync());

        Assert.Equal(
            ["EX_PitchOccupancies_NoOverlap", "audit_no_edit", "consents_append_only", "stadium_layout_documents_fixed", "stadium_layouts_fixed"],
            rules.Order(StringComparer.Ordinal));
    }

    [Fact]
    public void The_stadium_layouts_are_shipped_with_the_api() =>
        Assert.True(File.Exists(Path.Combine(AppContext.BaseDirectory, "Layouts", "grand-oasis.json")));

    [Fact]
    public async Task One_failing_expiry_does_not_stop_the_others()
    {
        await using var own = await TestApp.StartAsync(settings => settings.Services = services => services
            .AddScoped<IExpiring, BrokenExpiry>()
            .AddScoped<IExpiring, WorkingExpiry>());

        Assert.Equal(3, await own.ExpireAsync());
    }

    private sealed class BrokenExpiry : IExpiring
    {
        public Task<int> ExpireAsync(DateTimeOffset now, CancellationToken cancellationToken) =>
            throw new InvalidOperationException("broken");
    }

    private sealed class WorkingExpiry : IExpiring
    {
        public Task<int> ExpireAsync(DateTimeOffset now, CancellationToken cancellationToken) => Task.FromResult(3);
    }
}
