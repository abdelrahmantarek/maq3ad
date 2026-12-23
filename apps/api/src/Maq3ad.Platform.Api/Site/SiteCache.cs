using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Http;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Site;

/// <summary>Section <c>SiteCache</c>. Without both values nothing is sent and pages change when their cache runs out.</summary>
public sealed class SiteCacheOptions
{
    public const string Section = "SiteCache";

    /// <summary>Full address of the site's <c>/internal/revalidate</c>, as the API reaches it.</summary>
    public string? Url { get; set; }

    /// <summary>The same value as the site's <c>REVALIDATE_SECRET</c>.</summary>
    public string? Secret { get; set; }

    internal bool IsConfigured => !string.IsNullOrWhiteSpace(Url) && !string.IsNullOrWhiteSpace(Secret);

    internal static IEnumerable<string> Check(SiteCacheOptions options, IHostEnvironment environment)
    {
        if (string.IsNullOrWhiteSpace(options.Url) && string.IsNullOrWhiteSpace(options.Secret))
        {
            yield break;
        }

        if (string.IsNullOrWhiteSpace(options.Url))
        {
            if (!environment.IsDevelopment())
            {
                yield return "SiteCache:Url is not set, but SiteCache:Secret is. Set both or neither.";
            }
        }
        else if (!Uri.TryCreate(options.Url, UriKind.Absolute, out var url)
            || (url.Scheme != Uri.UriSchemeHttp && url.Scheme != Uri.UriSchemeHttps) || url.UserInfo.Length > 0)
        {
            yield return "SiteCache:Url must be a full http or https address without credentials.";
        }

        if (CheckedOptions.SecretProblem("SiteCache:Secret", options.Secret, environment) is { } problem)
        {
            yield return problem;
        }
    }
}

/// <summary>The tags the site stores its public data under. A new one has to be added on the site as well.</summary>
public static class SiteCacheTags
{
    /// <summary>The list of pitches, their pages and the areas.</summary>
    public const string Pitches = "pitches";

    /// <summary>Every list that shows matches.</summary>
    public const string Matches = "matches";

    /// <summary>The page of one match.</summary>
    public static string Match(string slug) => $"match:{slug}";
}

/// <summary>Tells the customer site which of its prerendered pages are out of date.</summary>
public interface ISiteCache
{
    /// <summary>
    /// Call it next to the write. Inside a transaction the message waits for the commit and is dropped
    /// with a rollback. It is sent in the background and never delays or fails the request.
    /// </summary>
    void Invalidate(params string[] tags);
}

internal sealed class SiteCache(PlatformDbContext db, SiteCacheQueue queue) : ISiteCache
{
    public void Invalidate(params string[] tags) => db.AfterCommit(() => queue.Add(tags));
}

/// <summary>Tags waiting to be sent. A tag waits once, however often it was changed, so the queue stays small.</summary>
internal sealed class SiteCacheQueue(IOptions<SiteCacheOptions> options) : IDisposable
{
    private readonly bool enabled = options.Value.IsConfigured;
    private readonly Lock gate = new();
    private readonly SemaphoreSlim filled = new(0, 1);
    private List<string> waiting = [];

    public void Add(IEnumerable<string> tags)
    {
        if (!enabled)
        {
            return;
        }

        lock (gate)
        {
            waiting = [.. waiting.Union(tags)];
            if (waiting.Count > 0 && filled.CurrentCount == 0)
            {
                filled.Release();
            }
        }
    }

    public Task WaitAsync(CancellationToken cancellationToken) => filled.WaitAsync(cancellationToken);

    public IReadOnlyList<string> TakeAll()
    {
        lock (gate)
        {
            var taken = waiting;
            waiting = [];
            return taken;
        }
    }

    public void Dispose() => filled.Dispose();
}

/// <summary>Sends what waits in the queue. A message that fails for good is logged; the page's own lifetime then ends it.</summary>
internal sealed class SiteCacheSender(
    SiteCacheQueue queue, IHttpClientFactory clients, IOptions<SiteCacheOptions> options, ILogger<SiteCacheSender> logger)
{
    public const string ClientName = "site-cache";

    /// <summary>What the site accepts in one message.</summary>
    private const int TagsPerMessage = 20;

    private static readonly TimeSpan[] Pauses = [TimeSpan.FromSeconds(1), TimeSpan.FromSeconds(4)];

    public async Task SendWaitingAsync(CancellationToken cancellationToken)
    {
        foreach (var tags in queue.TakeAll().Chunk(TagsPerMessage))
        {
            await SendAsync(tags, cancellationToken);
        }
    }

    private async Task SendAsync(string[] tags, CancellationToken cancellationToken)
    {
        for (var attempt = 0; ; attempt++)
        {
            var (problem, final) = await TryAsync(tags);
            if (problem is null)
            {
                return;
            }

            if (final || attempt == Pauses.Length || cancellationToken.IsCancellationRequested)
            {
                logger.LogWarning("The site did not clear {Tags} from its cache: {Problem}", string.Join(", ", tags), problem);
                return;
            }

            // Cut short when the application stops: one last attempt follows at once.
            await Task.Delay(Pauses[attempt], cancellationToken).ConfigureAwait(ConfigureAwaitOptions.SuppressThrowing);
        }
    }

    /// <summary>What went wrong, if anything, and whether trying again is pointless.</summary>
    private async Task<(string? Problem, bool Final)> TryAsync(string[] tags)
    {
        try
        {
            using var client = clients.CreateClient(ClientName);
            using var request = new HttpRequestMessage(HttpMethod.Post, options.Value.Url);
            request.Headers.Authorization = new("Bearer", options.Value.Secret);
            request.Content = JsonContent.Create(new { tags });
            using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead);
            var status = (int)response.StatusCode;
            return response.IsSuccessStatusCode ? (null, true) : ($"it answered {status}", status is >= 300 and < 500 and not 408 and not 429);
        }
        catch (Exception exception) when (exception is HttpRequestException or OperationCanceledException)
        {
            return (exception is HttpRequestException { HttpRequestError: var error } ? $"no answer ({error})" : "no answer in time", false);
        }
    }
}

internal sealed class SiteCacheWorker(
    SiteCacheQueue queue, SiteCacheSender sender, IOptions<WorkerOptions> workers, IOptions<SiteCacheOptions> options,
    ILogger<SiteCacheWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!workers.Value.Enabled || !options.Value.IsConfigured)
        {
            return;
        }

        while (!stoppingToken.IsCancellationRequested)
        {
            // When the application stops, what still waits is sent once more.
            await queue.WaitAsync(stoppingToken).ConfigureAwait(ConfigureAwaitOptions.SuppressThrowing);
            try
            {
                await sender.SendWaitingAsync(stoppingToken);
            }
            catch (Exception exception)
            {
                logger.LogError(exception, "Clearing the site's cache failed");
            }
        }
    }
}

internal static class SiteCacheSetup
{
    public static IServiceCollection AddSiteCache(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddCheckedOptions<SiteCacheOptions>(configuration, SiteCacheOptions.Section, SiteCacheOptions.Check);
        services.AddScoped<ISiteCache, SiteCache>();
        services.AddSingleton<SiteCacheQueue>();
        services.AddSingleton<SiteCacheSender>();
        services.AddHostedService<SiteCacheWorker>();
        services.AddHttpClient(SiteCacheSender.ClientName, client => client.Timeout = TimeSpan.FromSeconds(5))
            .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler
            {
                AllowAutoRedirect = false,
                UseCookies = false,
                PooledConnectionLifetime = TimeSpan.FromMinutes(5),
            })
            // The client's own log lines would name the address and the headers.
            .RemoveAllLoggers();
        return services;
    }
}
