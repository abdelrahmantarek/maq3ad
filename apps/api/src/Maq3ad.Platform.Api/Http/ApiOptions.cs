namespace Maq3ad.Platform.Api.Http;

/// <summary>Section <c>Api</c>.</summary>
public sealed class ApiOptions
{
    public const string Section = "Api";

    /// <summary>Which groups of endpoints this process serves: <c>app</c>, <c>panel</c>, <c>dev</c>.</summary>
    public string[] Surfaces { get; set; } = [];

    /// <summary>Origins of the site and the panel, e.g. <c>https://example.org</c>. Writes from others are refused.</summary>
    public string[] AllowedOrigins { get; set; } = [];

    /// <summary>
    /// Proxies (addresses or CIDR ranges) whose <c>X-Forwarded-For</c> is believed. Loopback always is.
    /// </summary>
    public string[] TrustedProxies { get; set; } = [];

    internal static IEnumerable<string> Check(ApiOptions options, IHostEnvironment environment)
    {
        if (options.Surfaces.Length == 0)
        {
            yield return "Api:Surfaces must name at least one of: app, panel.";
        }

        foreach (var surface in options.Surfaces.Where(surface => !Http.Surfaces.All.Contains(surface)))
        {
            yield return $"Api:Surfaces contains '{surface}'; known surfaces are {string.Join(", ", Http.Surfaces.All)}.";
        }

        if (options.Surfaces.Contains(Http.Surfaces.Dev) && !environment.IsDevelopment())
        {
            yield return "Api:Surfaces contains 'dev', which is only allowed in development.";
        }

        if (options.AllowedOrigins.Length == 0 && !environment.IsDevelopment())
        {
            yield return "Api:AllowedOrigins must list the origins of the site and the panel.";
        }

        foreach (var origin in options.AllowedOrigins.Where(origin =>
            !Uri.TryCreate(origin, UriKind.Absolute, out var uri) || uri.GetLeftPart(UriPartial.Authority) != origin))
        {
            yield return $"Api:AllowedOrigins contains '{origin}', which is not an origin like https://example.org.";
        }

        foreach (var proxy in options.TrustedProxies.Where(proxy =>
            !System.Net.IPNetwork.TryParse(proxy, out _) && !System.Net.IPAddress.TryParse(proxy, out _)))
        {
            yield return $"Api:TrustedProxies contains '{proxy}', which is not an address or a CIDR range.";
        }
    }
}
