using Maq3ad.Platform.Api.Errors;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Http;

/// <summary>
/// The two rules for every request that changes something. The sessions are cookies, so a page of
/// another site must not be able to write with them: a custom header cannot be sent across sites
/// without a preflight (which nothing here answers), and browsers say where a request came from.
/// </summary>
internal sealed class RequestRules(RequestDelegate next, IOptions<ApiOptions> options, IHostEnvironment environment)
{
    public const string ClientHeader = "X-Maq3ad-Client";

    private readonly HashSet<string> allowedOrigins = new(options.Value.AllowedOrigins, StringComparer.OrdinalIgnoreCase);

    public Task InvokeAsync(HttpContext context)
    {
        var request = context.Request;
        if (HttpMethods.IsGet(request.Method) || HttpMethods.IsHead(request.Method) || HttpMethods.IsOptions(request.Method))
        {
            return next(context);
        }

        if (!IsFromOurSites(request))
        {
            return ProblemWriter.WriteAsync(context, CommonErrors.CrossSiteBlocked);
        }

        return string.IsNullOrWhiteSpace(request.Headers[ClientHeader])
            ? ProblemWriter.WriteAsync(context, CommonErrors.ClientHeaderRequired)
            : next(context);
    }

    private bool IsFromOurSites(HttpRequest request)
    {
        // Browsers always send at least one of the two on a write; other clients (an app, curl)
        // send neither and hold no ambient cookies that a third party could abuse.
        var site = request.Headers["Sec-Fetch-Site"].ToString();
        if (site is "cross-site")
        {
            return false;
        }

        var origin = request.Headers.Origin.ToString();
        if (origin.Length == 0)
        {
            return site is "" or "same-origin" or "none";
        }

        return allowedOrigins.Contains(origin)
            || (Uri.TryCreate(origin, UriKind.Absolute, out var uri) && (IsThisHost(uri, request) || IsLocalDevelopment(uri)));
    }

    private static bool IsThisHost(Uri origin, HttpRequest request) =>
        string.Equals(origin.Authority, request.Host.Value, StringComparison.OrdinalIgnoreCase)
        && string.Equals(origin.Scheme, request.Scheme, StringComparison.OrdinalIgnoreCase);

    private bool IsLocalDevelopment(Uri origin) => environment.IsDevelopment() && origin.IsLoopback;
}
