using System.Collections.Concurrent;
using System.Net;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Dev;
using Maq3ad.Platform.Api.Http;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Maq3ad.Platform.Api.Tests.Core;

/// <summary>Limits, logs, leftovers and the development helpers.</summary>
public sealed class ProtectionTests(TestApp app) : IClassFixture<TestApp>
{
    [Fact]
    public async Task Guessing_a_password_is_slowed_down_per_endpoint()
    {
        await using var limited = await LimitedAsync(writes: 20);
        var visitor = limited.Visitor();
        for (var attempt = 0; attempt < 3; attempt++)
        {
            (await visitor.PostAsync("auth/login", new { email = "a@maq3ad.test", password = "wrong-1" })).ExpectProblem(401, "invalid_credentials");
        }

        // A new browser does not help: the address counts.
        var refused = await limited.Visitor().PostAsync("auth/login", new { email = "b@maq3ad.test", password = "wrong-1" });

        var problem = refused.ExpectProblem(429, "rate_limited");
        var seconds = int.Parse(Assert.Single(refused.Message.Headers.GetValues("Retry-After")));
        Assert.InRange(seconds, 1, 60);
        Assert.Equal(seconds, problem.Params!["retryAfterSeconds"].GetInt32());
        (await visitor.PostAsync("auth/password/forgot", new { email = "a@maq3ad.test" })).Expect(202);
        (await visitor.GetAsync("auth/session")).Expect(200);
    }

    [Fact]
    public async Task Changing_the_address_within_one_IPv6_network_does_not_help()
    {
        await using var limited = await LimitedAsync(writes: 20);
        Task<ApiResponse> TryAsync(string address) => limited.Visitor().SendAsync(
            HttpMethod.Post, "auth/login", new { email = "a@maq3ad.test", password = "wrong-1" }, ("X-Forwarded-For", address));

        for (var host = 1; host <= 3; host++)
        {
            (await TryAsync($"2001:db8:1:2::{host}")).ExpectProblem(401, "invalid_credentials");
        }

        (await TryAsync("2001:db8:1:2:ffff:ffff:ffff:ffff")).ExpectProblem(429, "rate_limited");
        (await TryAsync("2001:db8:1:3::1")).ExpectProblem(401, "invalid_credentials");
    }

    [Theory]
    [InlineData("198.51.100.7", "198.51.100.7")]
    [InlineData("::ffff:198.51.100.7", "198.51.100.7")]
    [InlineData("2001:db8:1:2:3:4:5:6", "2001:db8:1:2::/64")]
    [InlineData("2001:db8:1:2::", "2001:db8:1:2::/64")]
    [InlineData("fe80::1%4", "fe80::/64")]
    [InlineData("::1", "::/64")]
    [InlineData(null, "unknown")]
    public void Limits_count_an_IPv6_network_as_one_caller(string? address, string caller) =>
        Assert.Equal(caller, RateLimits.Caller(address is null ? null : IPAddress.Parse(address)));

    [Fact]
    public async Task Writes_are_limited_per_session_and_reads_are_not()
    {
        await using var limited = await LimitedAsync();
        var busy = await limited.GuestAsync();
        // A session usually starts with a read; that must not lift the limit on its writes.
        (await busy.GetAsync("auth/session")).Expect(200);
        for (var write = 0; write < 5; write++)
        {
            (await busy.PatchAsync("me", new { locale = "en" })).Expect(200);
        }

        (await busy.PatchAsync("me", new { locale = "en" })).ExpectProblem(429, "rate_limited");
        (await busy.GetAsync("auth/session")).Expect(200);
        (await (await limited.GuestAsync()).PatchAsync("me", new { locale = "en" })).Expect(200);
    }

    [Fact]
    public async Task G3_the_log_never_says_who_somebody_is()
    {
        var log = new LogCollector();
        await using var logged = await TestApp.StartAsync(settings =>
        {
            // As deployed, with the levels of the committed settings instead of the tests' quieter ones.
            settings.Environment = "Production";
            settings.Values["Logging:LogLevel:Default"] = "Information";
            settings.Values["Logging:LogLevel:Microsoft.AspNetCore"] = "Warning";
            settings.Services = services =>
            {
                ProbeApp.AddProbes(services);
                services.AddSingleton<ILoggerProvider>(log);
            };
        });
        var browser = logged.Visitor();
        var account = new
        {
            name = "Loggable Person", email = "loggable@maq3ad.test", password = TestClient.Password, phone = "+201009998887",
            locale = "en", acceptance = new { terms = true, termsVersion = "2026-12-24.2" },
        };
        (await browser.PostAsync("auth/register", account)).Expect(200);
        (await logged.Visitor().PostAsync("auth/register", account)).ExpectProblem(409, "email_taken");
        (await logged.Visitor().PostAsync("auth/login", new { account.email, password = "wrong-1" })).ExpectProblem(401, "invalid_credentials");
        (await logged.Visitor().PostAsync("auth/password/forgot", new { account.email })).Expect(202);
        var feed = (await browser.PostAsync("me/calendar-feed")).Json.GetProperty("url").GetString()!;
        (await logged.Visitor().GetAsync(new Uri(feed).AbsolutePath)).Expect(200);
        // What the database says about a duplicate names the duplicate.
        await Assert.ThrowsAsync<DbUpdateException>(() => logged.DbAsync(db =>
        {
            var twin = AccountsService.NewGuest(logged.Now, "en");
            twin.NormalizedEmail = "LOGGABLE@MAQ3AD.TEST";
            db.Users.Add(twin);
            return db.SaveChangesAsync();
        }));
        (await browser.GetAsync("probe/crash")).ExpectProblem(500, "internal_error");
        var session = browser.Cookies.GetAllCookies()["mq_session"]!.Value;

        // The crash proves that the collector listens at all.
        Assert.Contains(log.Lines, line => line.Contains("secret detail", StringComparison.Ordinal));
        Assert.Contains(log.Lines, line => line.Contains("IX_Users_NormalizedEmail", StringComparison.Ordinal));
        foreach (var secret in new[] { "Loggable", "9998887", TestClient.Password, "wrong-1", session, Path.GetFileNameWithoutExtension(feed) })
        {
            var line = log.Lines.FirstOrDefault(line => line.Contains(secret, StringComparison.OrdinalIgnoreCase));
            Assert.True(line is null, $"'{secret}' was logged: {line}");
        }
    }

    [Fact]
    public async Task Leftovers_are_deleted_and_what_still_works_is_kept()
    {
        await using var own = await TestApp.StartAsync(_ => { });
        var member = await own.MemberAsync("tidy@maq3ad.test");
        (await own.Visitor().PostAsync("auth/password/forgot", new { email = member.Email })).Expect(202);
        var claimed = await own.UseAsync(services => services.GetRequiredService<PlatformDbContext>().InTransactionAsync(
            token => services.GetRequiredService<IRequestLedger>().ClaimAsync(
                member.UserId, "probe", TestClient.NewRequestId(), "print", Guid.NewGuid(), token),
            CancellationToken.None));
        Assert.False(claimed.Failed);

        Assert.Equal(0, await TidyAsync(own));
        own.Clock.Advance(TimeSpan.FromDays(2));
        // The link that nobody used.
        Assert.Equal(1, await TidyAsync(own));
        own.Clock.Advance(TimeSpan.FromDays(6));
        Assert.Equal(1, await TidyAsync(own));
        Assert.Equal(0, await own.DbAsync(db => db.ClaimedRequests.CountAsync()));
        (await member.GetAsync("me/export")).Expect(200);
    }

    [Fact]
    public async Task The_clock_can_be_moved_and_put_back_in_development()
    {
        await using var own = await TestApp.StartAsync(_ => { });
        var dev = own.Visitor("api/dev");

        var moved = (await dev.PostAsync("clock/advance", new { seconds = 3600 })).Read<DevClock>();

        Assert.Equal(3600, moved.OffsetSeconds);
        Assert.InRange(moved.ServerTime, DateTimeOffset.UtcNow.AddMinutes(59), DateTimeOffset.UtcNow.AddMinutes(61));
        Assert.InRange((await own.Visitor().GetAsync("auth/session")).Read<SessionInfo>().ServerTime,
            DateTimeOffset.UtcNow.AddMinutes(59), DateTimeOffset.UtcNow.AddMinutes(61));
        (await dev.PostAsync("clock/advance", new { seconds = 0 })).ExpectInvalid("seconds");
        Assert.Equal(0, (await dev.DeleteAsync("clock")).Read<DevClock>().OffsetSeconds);
    }

    [Fact]
    public async Task The_mailbox_shows_what_would_have_been_sent()
    {
        var member = await app.MemberAsync("mailbox@maq3ad.test");
        (await app.Visitor().PostAsync("auth/password/forgot", new { email = member.Email })).Expect(202);
        var dev = app.Visitor("api/dev");

        var mail = Assert.Single((await dev.GetAsync("mailbox?to=Mailbox@maq3ad.test")).Read<DevMails>().Items);

        Assert.Equal((member.Email, "resetPassword"), (mail.To, mail.Kind));
        Assert.Contains("افتح الرابط خلال ساعة", mail.Text);
        Assert.Empty((await dev.GetAsync("mailbox?to=nobody@maq3ad.test")).Read<DevMails>().Items);
    }

    [Theory]
    [InlineData("app", "/api/app/v1/auth/login", "/api/panel/")]
    [InlineData("panel", null, "/api/app/")]
    public async Task Development_describes_each_surface(string surface, string? expected, string foreign)
    {
        var paths = (await app.Visitor("api/dev").GetAsync($"openapi/{surface}.json")).Json.GetProperty("paths")
            .EnumerateObject().Select(path => path.Name).ToList();

        Assert.True(expected is null || paths.Contains(expected));
        Assert.DoesNotContain(paths, path => path.StartsWith(foreign, StringComparison.Ordinal));
    }

    private static Task<TestApp> LimitedAsync(int writes = 5) => TestApp.StartAsync(settings =>
    {
        settings.Values["RateLimits:Enabled"] = "true";
        settings.Values["RateLimits:SensitivePerMinute"] = "3";
        settings.Values["RateLimits:WritesPerMinute"] = $"{writes}";
    });

    private static Task<int> TidyAsync(TestApp app) =>
        app.UseAsync(services => services.GetRequiredService<Housekeeping>().RunAsync(CancellationToken.None));
}
