using System.Net;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Mvc.Testing.Handlers;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Maq3ad.Platform.Api.Tests.Harness;

/// <summary>What a test wants to be different from the defaults.</summary>
public sealed class TestAppSettings
{
    /// <summary><c>Development</c> by default, so that the <c>/api/dev</c> surface exists.</summary>
    public string Environment { get; set; } = "Development";

    /// <summary>Runs every development seeder before the first test.</summary>
    public bool Seed { get; set; }

    /// <summary>Configuration values by key, e.g. <c>["Demo:Enabled"] = "true"</c>.</summary>
    public Dictionary<string, string?> Values { get; } = [];

    /// <summary>Replaces services, after the application registered its own.</summary>
    public Action<IServiceCollection>? Services { get; set; }
}

/// <summary>
/// The whole application on a database of its own, created for the test and dropped afterwards.
/// Share one per class with <c>IClassFixture&lt;TestApp&gt;</c> (or <see cref="SeededTestApp"/>), or
/// start one with other settings: <c>await using var app = await TestApp.StartAsync(…)</c>.
/// The clock runs but can be moved, workers and rate limits are off, demo mode is off.
/// </summary>
public class TestApp : IAsyncLifetime, IAsyncDisposable
{
    private static readonly SemaphoreSlim TemplateGate = new(1, 1);
    private static readonly Dictionary<bool, string> Templates = [];

    private readonly TestAppSettings settings;
    private string? database;
    private Factory? factory;

    public TestApp()
        : this(new TestAppSettings())
    {
    }

    protected TestApp(TestAppSettings settings) => this.settings = settings;

    public static async Task<TestApp> StartAsync(Action<TestAppSettings> configure)
    {
        var settings = new TestAppSettings();
        configure(settings);
        var app = new TestApp(settings);
        await app.InitializeAsync();
        return app;
    }

    public IServiceProvider Services => Running.Services;

    /// <summary>The application's clock. It keeps running from wherever a test puts it.</summary>
    public ShiftableTimeProvider Clock => Services.GetRequiredService<ShiftableTimeProvider>();

    public DateTimeOffset Now => Clock.Now();

    private Factory Running => factory ?? throw new InvalidOperationException("The test application was not started.");

    private Uri Address => new(settings.Environment == "Development" ? "http://localhost" : "https://localhost");

    public async Task InitializeAsync()
    {
        database = TestDatabase.NewName();
        await TestDatabase.CopyAsync(await TemplateAsync(settings.Seed), database);
        factory = new Factory(settings, database);
    }

    public async Task DisposeAsync()
    {
        if (factory is not null)
        {
            await factory.DisposeAsync();
            factory = null;
        }

        if (database is not null)
        {
            await TestDatabase.DropAsync(database);
            database = null;
        }
    }

    async ValueTask IAsyncDisposable.DisposeAsync()
    {
        await DisposeAsync();
        GC.SuppressFinalize(this);
    }

    /// <summary>A visitor without a session, on the customer surface unless told otherwise.</summary>
    public TestClient Visitor(string surface = "api/app/v1") => Client(surface, null, null);

    /// <summary>A visitor with a guest session.</summary>
    public async Task<TestClient> GuestAsync(string locale = "ar")
    {
        var guest = AccountsService.NewGuest(Now, locale);
        return await SignedInAsync(guest, async services =>
        {
            var db = services.GetRequiredService<PlatformDbContext>();
            db.Users.Add(guest);
            await db.SaveChangesAsync();
        });
    }

    /// <summary>A signed-in member with a verified e-mail address.</summary>
    public Task<TestClient> MemberAsync(string? email = null, string password = TestClient.Password, string name = "Test Member", string? phone = null)
    {
        var member = NewAccount(UserKinds.Member, email ?? $"member-{Guid.NewGuid():N}@maq3ad.test", name);
        member.PhoneNumber = phone;
        return SignedInAsync(member, services => CreateAsync(services, member, password));
    }

    /// <summary>A signed-in staff member (<see cref="StaffRoles"/>) with the second factor done.</summary>
    public Task<TestClient> StaffAsync(string role = StaffRoles.Admin, string? email = null, string password = TestClient.Password)
    {
        var staff = NewAccount(UserKinds.Staff, email ?? $"{role}-{Guid.NewGuid():N}@maq3ad.test", $"Test {role}");
        staff.StaffRole = role;
        staff.TwoFactorEnabled = true;
        return SignedInAsync(staff, services => CreateAsync(services, staff, password));
    }

    /// <summary>Uses scoped services directly, the way a request would.</summary>
    public async Task<T> UseAsync<T>(Func<IServiceProvider, Task<T>> work)
    {
        await using var scope = Services.CreateAsyncScope();
        return await work(scope.ServiceProvider);
    }

    public Task UseAsync(Func<IServiceProvider, Task> work) => UseAsync(async services =>
    {
        await work(services);
        return true;
    });

    /// <summary>Reads or prepares rows.</summary>
    public Task<T> DbAsync<T>(Func<PlatformDbContext, Task<T>> work) =>
        UseAsync(services => work(services.GetRequiredService<PlatformDbContext>()));

    public Task DbAsync(Func<PlatformDbContext, Task> work) =>
        UseAsync(services => work(services.GetRequiredService<PlatformDbContext>()));

    /// <summary>Runs the expiry worker's work once, at the current (moved) time.</summary>
    public Task<int> ExpireAsync() => Services.GetRequiredService<ExpiryRunner>().RunAsync(CancellationToken.None);

    /// <summary>
    /// Where a text occurs in the database, as <c>Table.Column</c>: every text, JSON and array column
    /// of every table is searched, ignoring case. The proof that something was erased, or never stored.
    /// </summary>
    public Task<IReadOnlyList<string>> FindTextAsync(string text) => DbAsync(db => DatabaseSearch.FindAsync(db, text));

    /// <summary>
    /// Runs the same step many times at the same moment and returns every outcome, to prove that
    /// races are decided correctly.
    /// </summary>
    public static async Task<T[]> RaceAsync<T>(int contestants, Func<int, Task<T>> step)
    {
        var start = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var runs = Enumerable.Range(0, contestants).Select(async index =>
        {
            await start.Task;
            return await step(index);
        }).ToArray();
        start.SetResult();
        return await Task.WhenAll(runs);
    }

    private static AppUser NewAccount(string kind, string email, string name) => new()
    {
        Id = Guid.CreateVersion7(),
        Kind = kind,
        UserName = email,
        Email = email,
        EmailConfirmed = true,
        Name = name,
        CreatedAt = DateTimeOffset.UtcNow,
        LastSeenAt = DateTimeOffset.UtcNow,
    };

    private static async Task CreateAsync(IServiceProvider services, AppUser user, string password)
    {
        var created = await services.GetRequiredService<UserManager<AppUser>>().CreateAsync(user, password);
        Assert.True(created.Succeeded, string.Join(", ", created.Errors.Select(error => error.Code)));
    }

    private async Task<TestClient> SignedInAsync(AppUser user, Func<IServiceProvider, Task> create)
    {
        var staff = user.Kind == UserKinds.Staff;
        var token = await UseAsync(async services =>
        {
            await create(services);
            var (secret, _) = await services.GetRequiredService<SessionStore>().CreateAsync(
                user, staff ? SessionRealms.Panel : SessionRealms.Customer, complete: true, CancellationToken.None);
            return secret;
        });
        return staff
            ? Client("api/panel/v1", user, new Cookie("mq_panel", token, "/api/panel/v1", Address.Host))
            : Client("api/app/v1", user, new Cookie("mq_session", token, "/", Address.Host));
    }

    private TestClient Client(string surface, AppUser? user, Cookie? session)
    {
        var cookies = new CookieContainer();
        if (session is not null)
        {
            cookies.Add(session);
        }

        var http = Running.CreateDefaultClient(new Uri(Address, $"{surface}/"), new CookieContainerHandler(cookies));
        http.DefaultRequestHeaders.Add("X-Maq3ad-Client", "tests/1");
        http.DefaultRequestHeaders.Add("Accept-Language", "en");
        return new TestClient(http, cookies, user);
    }

    /// <summary>Creating the tables once and copying them is far faster than creating them per class.</summary>
    private static async Task<string> TemplateAsync(bool seeded)
    {
        await TemplateGate.WaitAsync();
        try
        {
            if (Templates.TryGetValue(seeded, out var known))
            {
                return known;
            }

            if (Templates.Count == 0)
            {
                await TestDatabase.DropAbandonedAsync();
                AppDomain.CurrentDomain.ProcessExit += (_, _) =>
                {
                    foreach (var template in Templates.Values)
                    {
                        TestDatabase.DropAsync(template).GetAwaiter().GetResult();
                    }
                };
            }

            var name = TestDatabase.NewName();
            await using (var creator = new Factory(new TestAppSettings(), name))
            {
                await using var scope = creator.Services.CreateAsyncScope();
                var initializer = scope.ServiceProvider.GetRequiredService<DatabaseInitializer>();
                await initializer.MigrateAsync(CancellationToken.None);
                Templates[seeded] = name;
                if (seeded)
                {
                    await initializer.SeedAsync(CancellationToken.None);
                }
            }

            return name;
        }
        finally
        {
            TemplateGate.Release();
        }
    }

    private sealed class Factory(TestAppSettings settings, string database) : WebApplicationFactory<Program>
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment(settings.Environment);
            var values = new Dictionary<string, string?>
            {
                ["ConnectionStrings:Platform"] = TestDatabase.ConnectionTo(database),
                ["Workers:Enabled"] = "false",
                ["RateLimits:Enabled"] = settings.Environment == "Development" ? "false" : "true",
                ["Logging:LogLevel:Default"] = "Warning",
                ["Logging:LogLevel:Microsoft.AspNetCore"] = "Error",
                ["Demo:Enabled"] = "false",
                // A developer's own settings may name a site that is running: no test may write to it.
                ["SiteCache:Url"] = "",
                ["SiteCache:Secret"] = "",
            };
            if (settings.Environment != "Development")
            {
                values["Platform:SiteUrl"] = "https://localhost";
                values["Api:AllowedOrigins:0"] = "https://localhost";
                values["Legal:DataRegion"] = "SA";
            }

            foreach (var (key, value) in values.Concat(settings.Values).GroupBy(pair => pair.Key).Select(group => group.Last()))
            {
                builder.UseSetting(key, value);
            }

            builder.ConfigureTestServices(services =>
            {
                services.TryAddSingleton<ShiftableTimeProvider>();
                services.Replace(ServiceDescriptor.Singleton<TimeProvider>(
                    provider => provider.GetRequiredService<ShiftableTimeProvider>()));
                settings.Services?.Invoke(services);
            });
        }
    }
}

/// <summary>A <see cref="TestApp"/> whose database holds the development data.</summary>
public sealed class SeededTestApp() : TestApp(new TestAppSettings { Seed = true });
