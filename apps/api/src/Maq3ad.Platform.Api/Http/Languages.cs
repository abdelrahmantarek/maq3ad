using Microsoft.Net.Http.Headers;

namespace Maq3ad.Platform.Api.Http;

public static class Languages
{
    public const string Arabic = "ar";
    public const string English = "en";

    public static bool IsSupported(string? language) => language is Arabic or English;

    /// <summary>The language for messages, from <c>Accept-Language</c>; Arabic unless English is preferred.</summary>
    public static string Language(this HttpContext context)
    {
        if (!StringWithQualityHeaderValue.TryParseList(context.Request.Headers.AcceptLanguage, out var wanted))
        {
            return Arabic;
        }

        foreach (var value in wanted.OrderByDescending(value => value.Quality ?? 1))
        {
            var primary = value.Value.AsSpan();
            var dash = primary.IndexOf('-');
            primary = dash < 0 ? primary : primary[..dash];
            if (primary.Equals(English, StringComparison.OrdinalIgnoreCase))
            {
                return English;
            }

            if (primary.Equals(Arabic, StringComparison.OrdinalIgnoreCase))
            {
                return Arabic;
            }
        }

        return Arabic;
    }
}
