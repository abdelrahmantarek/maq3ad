using System.Globalization;
using System.Net;
using System.Net.Sockets;
using System.Threading.RateLimiting;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Errors;

namespace Maq3ad.Platform.Api.Http;

/// <summary>Section <c>RateLimits</c>: how many requests one caller may send.</summary>
public sealed class RateLimitOptions
{
    public const string Section = "RateLimits";

    public bool Enabled { get; set; } = true;

    /// <summary>Attempts per minute and address (of IPv6 the /64) on a <see cref="RateLimits.Sensitive"/> endpoint.</summary>
    public int SensitivePerMinute { get; set; } = 10;

    /// <summary>New guest sessions per minute and address (many people can share one address).</summary>
    public int GuestsPerMinute { get; set; } = 30;

    /// <summary>Writes per minute and session.</summary>
    public int WritesPerMinute { get; set; } = 120;

    /// <summary>Requests of any kind per minute and address.</summary>
    public int RequestsPerMinute { get; set; } = 1200;

    internal static IEnumerable<string> Check(RateLimitOptions options, IHostEnvironment environment)
    {
        if (!options.Enabled && !environment.IsDevelopment())
        {
            yield return "RateLimits:Enabled can only be turned off in development.";
        }

        if (options.SensitivePerMinute < 1 || options.GuestsPerMinute < 1 || options.WritesPerMinute < 1 || options.RequestsPerMinute < 1)
        {
            yield return "RateLimits values must be at least 1.";
        }
    }
}

/// <summary>
/// Named policies for <c>[EnableRateLimiting(…)]</c>. Every request already counts against a
/// general limit, and every write against a stricter one; name a policy only for endpoints that
/// guess secrets or create accounts.
/// </summary>
public static class RateLimits
{
    /// <summary>Sign-in, registration, password recovery, second factor: a few attempts per minute.</summary>
    public const string Sensitive = "sensitive";

    /// <summary>Creating a guest session.</summary>
    public const string Guests = "guests";

    internal static IServiceCollection AddRateLimits(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddCheckedOptions<RateLimitOptions>(configuration, RateLimitOptions.Section, RateLimitOptions.Check);
        var limits = configuration.GetSection(RateLimitOptions.Section).Get<RateLimitOptions>() ?? new RateLimitOptions();
        return services.AddRateLimiter(limiter =>
        {
            limiter.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            limiter.OnRejected = async (context, _) =>
            {
                var wait = context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter)
                    ? retryAfter
                    : TimeSpan.FromMinutes(1);
                var seconds = Math.Max(1, (int)Math.Ceiling(wait.TotalSeconds));
                context.HttpContext.Response.Headers.RetryAfter = seconds.ToString(CultureInfo.InvariantCulture);
                await ProblemWriter.WriteAsync(context.HttpContext, CommonErrors.RateLimited.With(("retryAfterSeconds", seconds)));
            };

            // The endpoint is part of the key: a wrong password does not use up the reset attempts.
            limiter.AddPolicy(Sensitive, context => Window(
                $"{Address(context)} {context.GetEndpoint()?.DisplayName}", limits.SensitivePerMinute, limits.Enabled));
            limiter.AddPolicy(Guests, context => Window(Address(context), limits.GuestsPerMinute, limits.Enabled));

            limiter.GlobalLimiter = PartitionedRateLimiter.CreateChained(
                PartitionedRateLimiter.Create<HttpContext, string>(context =>
                    Window(Address(context), limits.RequestsPerMinute, limits.Enabled)),
                // Reads need a key of their own: the first request of a key decides how all of them are limited.
                PartitionedRateLimiter.Create<HttpContext, string>(context => IsWrite(context.Request.Method)
                    ? Window(Session(context), limits.WritesPerMinute, limits.Enabled)
                    : Window("reads", 0, enabled: false)));
        });
    }

    private static RateLimitPartition<string> Window(string key, int permits, bool enabled) => enabled
        ? RateLimitPartition.GetSlidingWindowLimiter(key, _ => new SlidingWindowRateLimiterOptions
        {
            PermitLimit = permits,
            Window = TimeSpan.FromMinutes(1),
            SegmentsPerWindow = 6,
            QueueLimit = 0,
        })
        : RateLimitPartition.GetNoLimiter(key);

    private static bool IsWrite(string method) => !HttpMethods.IsGet(method) && !HttpMethods.IsHead(method);

    private static string Address(HttpContext context) => Caller(context.Connection.RemoteIpAddress);

    /// <summary>
    /// Whom an address stands for. An IPv6 connection comes with a /64 of its own, so whoever sits behind it could take a
    /// new address for every attempt: the whole network counts as one. IPv4 addresses are the same in either notation.
    /// </summary>
    internal static string Caller(IPAddress? address)
    {
        if (address is null)
        {
            return "unknown";
        }

        if (address.AddressFamily != AddressFamily.InterNetworkV6 || address.IsIPv4MappedToIPv6)
        {
            return address.MapToIPv4().ToString();
        }

        var bytes = address.GetAddressBytes();
        Array.Clear(bytes, 8, 8);
        return $"{new IPAddress(bytes)}/64";
    }

    /// <summary>
    /// The cookie as sent: the limiter runs before authentication so that a flood never reaches the
    /// database. Inventing cookies gains nothing, the limit per address still counts.
    /// </summary>
    private static string Session(HttpContext context) => SessionCookies.Read(context.Request) ?? Address(context);
}
