using System.Collections.Concurrent;
using System.Net;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Matches;
using Maq3ad.Platform.Api.Site;
using Maq3ad.Platform.Api.Tests.Harness;
using Maq3ad.Platform.Api.Tests.Matches;
using Maq3ad.Platform.Api.Tests.Pitches;
using Maq3ad.Platform.Api.Tests.Ticketing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Maq3ad.Platform.Api.Tests.Site;

/// <summary>
/// Changes made by staff clear the site's cached pages. The worker is off, so <see cref="SiteCacheApp.SentAsync"/>
/// sends what waits and returns it.
/// </summary>
public sealed class SiteCacheTests(SiteCacheApp app) : PitchTest(app), IClassFixture<SiteCacheApp>
{
    [Fact]
    public async Task Every_change_of_a_match_clears_the_lists_and_its_own_page()
    {
        var admin = await app.StaffAsync();
        await app.SentAsync();

        var created = (await admin.PostAsync("matches", NewMatch(app.Now.AddDays(40)))).Read<PanelMatchView>(201);
        var expected = $$"""{"tags":["matches","match:{{created.Slug}}"]}""";
        Assert.Equal([expected], await app.SentAsync());
        Task<ApiResponse> ChangeAsync(object body) => admin.PatchAsync($"matches/{created.Id}", body);

        (await ChangeAsync(new { salesPaused = true, version = 1 })).Expect(200);
        Assert.Equal([expected], await app.SentAsync());
        (await ChangeAsync(new { prices = new[] { new { categoryId = 1, priceMinor = 95_000 } }, version = 2 })).Expect(200);
        Assert.Equal([expected], await app.SentAsync());
        (await ChangeAsync(new { kickoffAt = created.KickoffAt.AddHours(3), reason = "Television", version = 3 })).Expect(200);
        Assert.Equal([expected], await app.SentAsync());
        (await admin.PostAsync($"matches/{created.Id}/cancel", new { reason = "Storm", version = 4, requestId = Id() })).Expect(200);
        Assert.Equal([expected], await app.SentAsync());
    }

    [Fact]
    public async Task A_change_of_a_pitch_clears_the_pitches()
    {
        var pitch = await PitchAsync();
        var admin = await app.StaffAsync();
        await app.SentAsync();

        foreach (var (change, version) in new (object, int)[]
        {
            (new { priceMinor = 40_000, version = 0 }, 0),
            (new { openingHours = new[] { new { weekday = 1, opens = "10:00", closes = "20:00" } }, version = 1 }, 1),
            (new { active = false, version = 2 }, 2),
        })
        {
            var changed = await admin.PatchAsync($"pitches/{pitch}", change);
            changed.Expect(200);
            Assert.Equal(version + 1, changed.Json.GetProperty("version").GetInt32());
            Assert.Equal(["""{"tags":["pitches"]}"""], await app.SentAsync());
        }

        // Nothing is different, so nothing is out of date.
        (await admin.PatchAsync($"pitches/{pitch}", new { active = false, version = 3 })).Expect(200);
        Assert.Empty(await app.SentAsync());
    }

    [Fact]
    public async Task A_change_of_a_stadium_clears_the_matches_that_show_it()
    {
        var admin = await app.StaffAsync();
        var created = (await admin.PostAsync("stadiums", TestDrafts.New(TestDrafts.Single(), "Jade Yard"))).Read<StadiumView>(201);
        Task<ApiResponse> ChangeAsync(object body) => admin.PatchAsync($"stadiums/{created.Id}", body);
        // No match is played there, so no page shows it.
        (await ChangeAsync(new { city = new { ar = "مدينة", en = "Town" }, version = 1 })).Expect(200);
        await app.SentAsync();
        Assert.Empty(await SentAfterAsync(() => ChangeAsync(new { name = new { ar = "ساحة", en = "Jade Arena" }, version = 2 })));

        var match = (await admin.PostAsync("matches", new
        {
            competitionId = app.CompetitionId, homeTeamId = app.TeamIds[4], awayTeamId = app.TeamIds[5], stadiumId = created.Id,
            kickoffAt = MatchesRules.WholeSeconds(app.Now.AddDays(90)), prices = new[] { new { categoryId = 1, priceMinor = 50_000 } },
        })).Read<PanelMatchView>(201);
        await app.SentAsync();
        string[] expected = [$$"""{"tags":["matches","match:{{match.Slug}}"]}"""];

        Assert.Equal(expected, await SentAfterAsync(() => ChangeAsync(new { name = new { ar = "ساحة", en = "Jade Park" }, version = 3 })));
        // Another colour on the layout of the match, then a layout that the match does not get, then a stop for new matches.
        var draft = TestDrafts.Single().With("categories[0].color", "\"#111111\"");
        Assert.Equal(expected, await SentAfterAsync(() => admin.PutAsync($"stadiums/{created.Id}/layout", TestDrafts.Change(draft, 4))));
        draft.With("shape.stands[0].edge.x", "1");
        Assert.Empty(await SentAfterAsync(() => admin.PutAsync($"stadiums/{created.Id}/layout", TestDrafts.Change(draft, 5))));
        Assert.Empty(await SentAfterAsync(() => ChangeAsync(new { active = false, version = 6 })));

        async Task<IReadOnlyList<string>> SentAfterAsync(Func<Task<ApiResponse>> change)
        {
            (await change()).Expect(200);
            return await app.SentAsync();
        }
    }

    [Fact]
    public async Task Refused_changes_and_sales_send_nothing()
    {
        var (pitch, match) = (await PitchAsync(), await app.MatchAsync(kickoffIn: TimeSpan.FromDays(60)));
        var (admin, guest) = (await app.StaffAsync(), await app.GuestAsync());
        (await admin.PatchAsync($"matches/{match}", new { salesPaused = false, version = 1 })).Expect(200);
        await app.SentAsync();

        (await admin.PostAsync("matches", new { })).Expect(400);
        (await admin.PatchAsync($"matches/{match}", new { salesPaused = true, version = 9 })).Expect(409);
        // The same as before is not a change.
        (await admin.PatchAsync($"matches/{match}", new { salesPaused = false, version = 2 })).Expect(200);
        (await admin.PostAsync($"matches/{match}/cancel", new { reason = "Storm", version = 9, requestId = Id() })).Expect(409);
        (await admin.PatchAsync($"pitches/{pitch}", new { priceMinor = 1, version = 9 })).Expect(409);
        (await admin.PatchAsync($"pitches/{pitch}", new { priceMinor = 0, version = 0 })).Expect(400);
        await app.BuyAsync(guest, match, TicketingApp.FirstClass);
        await ConfirmAsync(guest, pitch, Local("2027-01-20 18:00"));

        Assert.Empty(await app.SentAsync());
    }

    [Fact]
    public async Task Inside_a_transaction_the_message_waits_for_the_outermost_commit()
    {
        await app.SentAsync();
        await app.UseAsync(async services =>
        {
            var (db, site) = (services.GetRequiredService<PlatformDbContext>(), services.GetRequiredService<ISiteCache>());

            var refused = await db.InTransactionAsync<bool>(_ => Tell(CommonErrors.NotFound), default);
            Assert.True(refused.Failed);
            await Assert.ThrowsAsync<InvalidOperationException>(() => db.InTransactionAsync<bool>(async _ =>
            {
                await Tell(true);
                throw new InvalidOperationException();
            }, default));
            Assert.Empty(await app.SentAsync());

            await db.InTransactionAsync<bool>(async token =>
            {
                await db.InTransactionAsync<bool>(_ => Tell(true), token);
                Assert.Empty(await app.SentAsync());
                return true;
            }, default);
            Assert.Equal(["""{"tags":["one","two"]}"""], await app.SentAsync());

            site.Invalidate("three");
            Assert.Equal(["""{"tags":["three"]}"""], await app.SentAsync());

            Task<Result<bool>> Tell(Result<bool> result)
            {
                site.Invalidate("one", "two");
                return Task.FromResult(result);
            }
        });
    }

    [Fact]
    public async Task Waiting_tags_are_sent_once_and_at_most_twenty_in_a_message()
    {
        await app.SentAsync();
        await app.UseAsync(services =>
        {
            var site = services.GetRequiredService<ISiteCache>();
            foreach (var number in Enumerable.Range(0, 25).Concat(Enumerable.Range(0, 25)))
            {
                site.Invalidate(SiteCacheTags.Matches, SiteCacheTags.Match($"m-{number}"));
            }

            return Task.CompletedTask;
        });

        var sent = await app.SentAsync();

        Assert.Equal([20, 6], sent.Select(body => body.Split(',').Length));
    }

    [Fact]
    public async Task A_site_that_does_not_answer_is_asked_three_times_and_then_only_logged()
    {
        var admin = await app.StaffAsync();
        var pitch = await PitchAsync();
        await app.SentAsync();
        app.Site.Answer = _ => Task.FromResult(new HttpResponseMessage(HttpStatusCode.ServiceUnavailable));
        try
        {
            (await admin.PatchAsync($"pitches/{pitch}", new { active = false, version = 0 })).Expect(200);
            Assert.Equal(3, (await app.SentAsync()).Count);

            // A wrong secret stays wrong.
            app.Site.Answer = _ => Task.FromResult(new HttpResponseMessage(HttpStatusCode.Unauthorized));
            (await admin.PatchAsync($"pitches/{pitch}", new { active = true, version = 1 })).Expect(200);
            Assert.Single(await app.SentAsync());

            app.Site.Answer = _ => throw new HttpRequestException(HttpRequestError.ConnectionError);
            await app.SendAsync(new CancellationToken(canceled: true));
        }
        finally
        {
            app.Site.Answer = SiteStub.Cleared;
        }

        Assert.Equal(2, app.Log.Lines.Count(line => line.Contains("The site did not clear pitches from its cache")));
        Assert.DoesNotContain(app.Log.Lines, line => line.Contains(SiteCacheApp.Secret));
        (await admin.PatchAsync($"pitches/{pitch}", new { active = false, version = 2 })).Expect(200);
        Assert.Single(await app.SentAsync());
    }

    [Fact]
    public async Task The_worker_sends_in_the_background_and_staff_do_not_wait_for_the_site()
    {
        await using var live = new SiteCacheApp(settings => settings.Values["Workers:Enabled"] = "true");
        await ((IAsyncLifetime)live).InitializeAsync();
        var (asked, answer) = (new TaskCompletionSource(), new TaskCompletionSource<HttpResponseMessage>());
        live.Site.Answer = _ =>
        {
            asked.TrySetResult();
            return answer.Task;
        };
        var match = await live.MatchAsync();
        var admin = await live.StaffAsync();

        (await admin.PatchAsync($"matches/{match}", new { salesPaused = true, version = 1 })).Expect(200);
        await asked.Task.WaitAsync(TimeSpan.FromSeconds(10));
        // The site still has not answered, and the panel goes on.
        (await admin.PatchAsync($"matches/{match}", new { salesPaused = false, version = 2 })).Expect(200);
        Assert.Single(live.Site.Requests);

        answer.SetResult(new HttpResponseMessage(HttpStatusCode.NoContent));
        for (var wait = 0; wait < 100 && live.Site.Requests.Count < 2; wait++)
        {
            await Task.Delay(50);
        }

        Assert.Equal(2, live.Site.Requests.Count);
        Assert.All(live.Site.Requests, request =>
            Assert.Equal(("POST", SiteCacheApp.Address, $"Bearer {SiteCacheApp.Secret}"), (request.Method, request.Address, request.Authorization)));
    }

    [Fact]
    public async Task Without_the_settings_nothing_is_sent()
    {
        await using var quiet = new SiteCacheApp(settings =>
        {
            settings.Values.Remove("SiteCache:Url");
            settings.Values.Remove("SiteCache:Secret");
        });
        await ((IAsyncLifetime)quiet).InitializeAsync();
        var match = await quiet.MatchAsync();

        (await (await quiet.StaffAsync()).PatchAsync($"matches/{match}", new { salesPaused = true, version = 1 })).Expect(200);

        Assert.Empty(await quiet.SentAsync());
    }

    [Theory]
    [InlineData(null, null, null)]
    [InlineData(SiteCacheApp.Address, SiteCacheApp.Secret, null)]
    [InlineData("https://maq3ad.test/internal/revalidate", SiteCacheApp.Secret, null)]
    [InlineData(SiteCacheApp.Address, null, "SiteCache:Secret")]
    [InlineData(SiteCacheApp.Address, "short", "SiteCache:Secret")]
    [InlineData(null, SiteCacheApp.Secret, "SiteCache:Url")]
    [InlineData("/internal/revalidate", SiteCacheApp.Secret, "SiteCache:Url")]
    [InlineData("ftp://site/internal/revalidate", SiteCacheApp.Secret, "SiteCache:Url")]
    [InlineData("http://user:pass@site/internal/revalidate", SiteCacheApp.Secret, "SiteCache:Url")]
    public void Outside_development_both_settings_are_there_and_sound_or_neither(string? url, string? secret, string? complaint)
    {
        var complaints = SiteCacheOptions.Check(new SiteCacheOptions { Url = url, Secret = secret }, new FakeEnvironment(Environments.Production)).ToList();

        if (complaint is null)
        {
            Assert.Empty(complaints);
        }
        else
        {
            Assert.StartsWith(complaint, Assert.Single(complaints));
        }
    }

    private object NewMatch(DateTimeOffset kickoffAt) => new
    {
        competitionId = app.CompetitionId,
        homeTeamId = app.TeamIds[2],
        awayTeamId = app.TeamIds[3],
        stadiumId = app.Stadium.Id,
        kickoffAt = MatchesRules.WholeSeconds(kickoffAt),
        prices = new[] { new { categoryId = 1, priceMinor = 90_000 } },
    };
}

/// <summary>The application with a site that writes down what it is told.</summary>
public sealed class SiteCacheApp : TicketingApp
{
    public const string Address = "http://site.test/internal/revalidate";
    public const string Secret = "w4Tn8ZkQ1rXv6LbY0sHd3GjM7cPf5UaE";

    public SiteCacheApp()
        : this(_ => { })
    {
    }

    internal SiteCacheApp(Action<TestAppSettings> configure)
        : this(new SiteStub(), new LogCollector(), configure)
    {
    }

    private SiteCacheApp(SiteStub site, LogCollector log, Action<TestAppSettings> configure)
        : base(Settings(site, log, configure)) => (Site, Log) = (site, log);

    public SiteStub Site { get; }

    public LogCollector Log { get; }

    /// <summary>Sends what waits and returns the bodies of the messages the site received.</summary>
    public async Task<IReadOnlyList<string>> SentAsync()
    {
        Site.Requests.Clear();
        await SendAsync(CancellationToken.None);
        return [.. Site.Requests.Select(request => request.Body)];
    }

    public Task SendAsync(CancellationToken cancellationToken) =>
        Services.GetRequiredService<SiteCacheSender>().SendWaitingAsync(cancellationToken);

    private static TestAppSettings Settings(SiteStub site, LogCollector log, Action<TestAppSettings> configure)
    {
        var settings = new TestAppSettings
        {
            Values = { ["SiteCache:Url"] = Address, ["SiteCache:Secret"] = Secret },
            Services = services =>
            {
                services.AddHttpClient(SiteCacheSender.ClientName).ConfigurePrimaryHttpMessageHandler(() => site);
                services.AddSingleton<ILoggerProvider>(log);
            },
        };
        configure(settings);
        return settings;
    }
}

public sealed record SiteRequest(string Method, string Address, string? Authorization, string Body);

public sealed class SiteStub : HttpMessageHandler
{
    public static readonly Func<SiteRequest, Task<HttpResponseMessage>> Cleared =
        _ => Task.FromResult(new HttpResponseMessage(HttpStatusCode.NoContent));

    public ConcurrentQueue<SiteRequest> Requests { get; } = [];

    public Func<SiteRequest, Task<HttpResponseMessage>> Answer { get; set; } = Cleared;

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage message, CancellationToken cancellationToken)
    {
        var request = new SiteRequest(
            message.Method.Method, message.RequestUri!.ToString(), message.Headers.Authorization?.ToString(),
            await message.Content!.ReadAsStringAsync(cancellationToken));
        Requests.Enqueue(request);
        return await Answer(request);
    }
}
