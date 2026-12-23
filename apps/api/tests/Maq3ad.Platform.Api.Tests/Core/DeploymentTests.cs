using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Http;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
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
    public async Task Initialising_and_seeding_twice_changes_nothing()
    {
        var before = await app.DbAsync(db => db.Users.CountAsync());

        await app.UseAsync(async services =>
        {
            var initializer = services.GetRequiredService<DatabaseInitializer>();
            await initializer.InitializeAsync(CancellationToken.None);
            await initializer.SeedAsync(CancellationToken.None);
        });

        Assert.Equal(before, await app.DbAsync(db => db.Users.CountAsync()));
        Assert.True(await app.DbAsync(db => db.Users.AnyAsync(user => user.Email == "member@maq3ad.test")));
    }

    [Fact]
    public async Task Reset_and_seed_only_run_in_development()
    {
        await using var live = await TestApp.StartAsync(settings => settings.Environment = "Production");

        await live.UseAsync(async services =>
        {
            var initializer = services.GetRequiredService<DatabaseInitializer>();
            await Assert.ThrowsAsync<InvalidOperationException>(() => initializer.ResetAsync(CancellationToken.None));
            await Assert.ThrowsAsync<InvalidOperationException>(() => initializer.SeedAsync(CancellationToken.None));
        });
    }

    [Fact]
    public async Task A_database_from_an_older_model_is_reported()
    {
        await using var old = await TestApp.StartAsync(_ => { });
        await old.DbAsync(db => db.SchemaStates.ExecuteUpdateAsync(set => set.SetProperty(state => state.ModelHash, "old")));

        (await old.Visitor().GetAsync("/api/health/ready")).ExpectProblem(503, "unavailable");
        await Assert.ThrowsAsync<InvalidOperationException>(() => old.UseAsync(services =>
            services.GetRequiredService<DatabaseInitializer>().InitializeAsync(CancellationToken.None)));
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

    private sealed class FakeEnvironment(string name) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = name;

        public string ApplicationName { get; set; } = "tests";

        public string ContentRootPath { get; set; } = "/";

        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
