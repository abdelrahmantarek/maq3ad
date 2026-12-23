using System.Text.RegularExpressions;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Matches;
using Maq3ad.Platform.Api.Panel;
using Maq3ad.Platform.Api.Site;
using Maq3ad.Platform.Api.Tests.Harness;
using Maq3ad.Platform.Api.Tests.Panel;
using Maq3ad.Platform.Api.Tests.Site;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Core;

/// <summary><c>db seed</c> on a server: only for a public demo, once, and without a password anybody could know.</summary>
public sealed partial class SampleDataTests(SampleDataTests.PublicDemo demo) : IClassFixture<SampleDataTests.PublicDemo>
{
    [Fact]
    public async Task A_public_demo_can_be_filled()
    {
        Assert.Equal(MatchesSeeder.Season.Count, await demo.App.DbAsync(db => db.Matches.CountAsync()));
        Assert.True(await demo.App.DbAsync(db => db.PitchBookings.AnyAsync()));
        Assert.True(await demo.App.DbAsync(db => db.SeatClaims.AnyAsync()));
    }

    [Fact]
    public async Task Filling_it_again_is_refused_and_changes_nothing()
    {
        var before = await CountAsync();

        var refused = await Assert.ThrowsAsync<InvalidOperationException>(() => RunAsync(demo.App, "db", "seed"));

        Assert.Contains("already has matches or pitches", refused.Message);
        Assert.Equal(before, await CountAsync());

        Task<(int, int, int)> CountAsync() => demo.App.DbAsync(async db =>
            (await db.Users.CountAsync(), await db.PitchBookings.CountAsync(), await db.SeatClaims.CountAsync()));
    }

    [Fact]
    public async Task Every_sample_account_gets_a_random_password_that_is_printed_once()
    {
        string[] accounts = [AccountSeeder.MemberEmail, PanelSeeder.AdminEmail, PanelSeeder.StaffEmail];
        var passwords = accounts.Select(demo.PasswordOf).ToList();

        Assert.All(passwords, password => Assert.True(password.Length >= 16));
        Assert.Distinct(passwords);
        (await demo.App.Visitor().PostAsync("auth/login", new { email = accounts[0], password = passwords[0] })).Expect(200);
    }

    [Fact]
    public async Task A_sample_admin_becomes_the_owners_with_a_reset()
    {
        // Nobody knows the second factor the account was made with, so its password alone opens nothing.
        var before = await demo.App.Visitor(PanelActors.Surface).LoginAsync(PanelSeeder.AdminEmail, demo.PasswordOf(PanelSeeder.AdminEmail));
        Assert.Equal(LoginSteps.TwoFactor, before.Read<PanelLoginResponse>().Step);

        var printed = await ConsoleOutput.OfAsync(() => RunAsync(demo.App, "staff", "reset", PanelSeeder.AdminEmail));
        var temporary = TemporaryPassword().Match(printed).Groups[1].Value;

        var owner = demo.App.Visitor(PanelActors.Surface);
        Assert.Equal(LoginSteps.TwoFactorSetup, (await owner.LoginAsync(PanelSeeder.AdminEmail, temporary)).Read<PanelLoginResponse>().Step);
        var secret = Base32.Decode((await owner.PostAsync("auth/2fa/setup")).Read<TwoFactorSetup>().SharedKey);
        (await owner.VerifyAsync(Totp.CodeAt(secret, demo.App.Now))).Expect(200);
        Assert.Equal(StaffRoles.Admin, (await owner.GetAsync("auth/session")).Read<PanelSession>().User!.Role);
    }

    [Fact]
    public void A_site_that_is_already_running_hears_about_it()
    {
        var message = Assert.Single(demo.Site.Requests).Body;

        Assert.All(
            [SiteCacheTags.Matches, SiteCacheTags.Pitches, SiteCacheTags.Match("oasis-falcons-v-marsa-stars")],
            tag => Assert.Contains($"\"{tag}\"", message));
    }

    [Fact]
    public async Task With_demo_mode_off_a_server_is_never_filled()
    {
        await using var live = await TestApp.StartAsync(settings => settings.Environment = "Production");

        var refused = await Assert.ThrowsAsync<InvalidOperationException>(() => RunAsync(live, "db", "seed"));

        Assert.Contains("only runs in demo mode", refused.Message);
        Assert.False(await live.DbAsync(db => db.Users.AnyAsync()));
    }

    [Theory]
    [InlineData("true")]
    [InlineData("false")]
    public async Task A_server_is_never_reset(string demoMode)
    {
        await using var live = await TestApp.StartAsync(settings =>
        {
            settings.Environment = "Production";
            settings.Values["Demo:Enabled"] = demoMode;
        });

        var refused = await Assert.ThrowsAsync<InvalidOperationException>(() => RunAsync(live, "db", "reset"));

        Assert.Contains("only runs in development", refused.Message);
    }

    [Fact]
    public async Task What_somebody_entered_is_not_mixed_with_samples()
    {
        await using var live = await TestApp.StartAsync(PublicDemo.Configure);
        await live.DbAsync(async db =>
        {
            db.Competitions.Add(new Competition { Id = Guid.CreateVersion7(), Slug = "own-cup", Name = new("كأس", "Cup") });
            await db.SaveChangesAsync();
        });

        await Assert.ThrowsAsync<InvalidOperationException>(() => RunAsync(live, "db", "seed"));

        Assert.False(await live.DbAsync(db => db.Users.AnyAsync()));
        Assert.False(await live.DbAsync(db => db.Pitches.AnyAsync()));
    }

    [Fact]
    public async Task A_step_that_fails_leaves_nothing_behind()
    {
        await using var live = await TestApp.StartAsync(settings =>
        {
            PublicDemo.Configure(settings);
            settings.Services = services => services.AddScoped<IDevelopmentSeeder, BrokenSeeder>();
        });

        await Assert.ThrowsAsync<NotSupportedException>(() => ConsoleOutput.OfAsync(() => RunAsync(live, "db", "seed")));

        // Empty again, so the next attempt is not refused.
        Assert.False(await live.DbAsync(db => db.Users.AnyAsync()));
        Assert.False(await live.DbAsync(db => db.Matches.AnyAsync()));
    }

    private static Task<int> RunAsync(TestApp target, string name, params string[] arguments) => target.UseAsync(services =>
        services.GetServices<IConsoleCommand>().Single(command => command.Name == name).RunAsync(arguments, CancellationToken.None));

    [GeneratedRegex(@"Temporary password[^:]*: (\S+)")]
    private static partial Regex TemporaryPassword();

    /// <summary>A deployment in demo mode after <c>db seed</c>.</summary>
    public sealed class PublicDemo : IAsyncLifetime
    {
        private string printed = "";

        public TestApp App { get; private set; } = null!;

        public SiteStub Site { get; } = new();

        public string PasswordOf(string account) => Regex.Match(printed, $@"Password of {Regex.Escape(account)} [^:]*:[^:]*: (\S+)").Groups[1].Value;

        internal static void Configure(TestAppSettings settings)
        {
            settings.Environment = "Production";
            settings.Values["Demo:Enabled"] = "true";
            settings.Values["Seed:CustomerPassword"] = "";
            settings.Values["Seed:StaffPassword"] = "";
        }

        public async Task InitializeAsync()
        {
            App = await TestApp.StartAsync(settings =>
            {
                Configure(settings);
                settings.Values["SiteCache:Url"] = SiteCacheApp.Address;
                settings.Values["SiteCache:Secret"] = SiteCacheApp.Secret;
                settings.Services = services =>
                    services.AddHttpClient(SiteCacheSender.ClientName).ConfigurePrimaryHttpMessageHandler(() => Site);
            });
            printed = await ConsoleOutput.OfAsync(async () => Assert.Equal(0, await RunAsync(App, "db", "seed")));
        }

        public Task DisposeAsync() => App.DisposeAsync();
    }

    /// <summary>After the accounts and the matches.</summary>
    private sealed class BrokenSeeder : IDevelopmentSeeder
    {
        public int Order => 25;

        public Task SeedAsync(CancellationToken cancellationToken) => throw new NotSupportedException();
    }
}
