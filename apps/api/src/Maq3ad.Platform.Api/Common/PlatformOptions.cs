namespace Maq3ad.Platform.Api.Common;

/// <summary>Section <c>Platform</c>.</summary>
public sealed class PlatformOptions
{
    public const string Section = "Platform";

    /// <summary>Public address of the customer site, for links in e-mails and calendars. No trailing slash.</summary>
    public string SiteUrl { get; set; } = "";

    /// <summary>
    /// The time zone of the platform: new stadiums and facilities get it, and lists that are not tied to one place,
    /// such as "my calendar" or the programme, are read in it.
    /// </summary>
    public string TimeZone { get; set; } = "Asia/Riyadh";

    internal static IEnumerable<string> Check(PlatformOptions options, IHostEnvironment environment)
    {
        if (!Uri.TryCreate(options.SiteUrl, UriKind.Absolute, out var site) || options.SiteUrl.EndsWith('/'))
        {
            yield return "Platform:SiteUrl must be the site's address without a trailing slash, e.g. https://example.org.";
        }
        else if (site.Scheme != Uri.UriSchemeHttps && !environment.IsDevelopment())
        {
            yield return "Platform:SiteUrl must use https.";
        }

        if (!TimeZoneInfo.TryFindSystemTimeZoneById(options.TimeZone, out _))
        {
            yield return $"Platform:TimeZone '{options.TimeZone}' is not a known time zone.";
        }
    }
}
