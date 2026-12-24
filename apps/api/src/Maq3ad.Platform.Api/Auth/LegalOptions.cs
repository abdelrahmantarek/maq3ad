using Maq3ad.Platform.Api.Demo;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Auth;

/// <summary>Section <c>Legal</c>.</summary>
public sealed class LegalOptions
{
    public const string Section = "Legal";

    /// <summary>The country whose customers the site serves.</summary>
    public const string HomeCountry = "SA";

    /// <summary>Version of the terms the site shows now, e.g. <c>2026-12</c>. Changing it asks everyone again.</summary>
    public string TermsVersion { get; set; } = "";

    /// <summary>Country the server stores data in, ISO 3166-1 alpha-2.</summary>
    public string DataRegion { get; set; } = "";

    internal static IEnumerable<string> Check(LegalOptions options, IHostEnvironment environment)
    {
        if (options.TermsVersion.Length is 0 or > 32)
        {
            yield return "Legal:TermsVersion must name the version of the published terms.";
        }

        if (options.DataRegion.Length != 2 || !options.DataRegion.All(char.IsAsciiLetterUpper))
        {
            yield return "Legal:DataRegion must be the two-letter country the data is stored in, e.g. SA.";
        }
    }
}

/// <summary>What the deployment tells its clients about terms and data (AC-2, AC-3).</summary>
public sealed class LegalTerms(IOptions<LegalOptions> options, IDemoMode demo)
{
    public LegalInfo Info { get; } = new(
        options.Value.TermsVersion,
        options.Value.DataRegion,
        TransferConsentRequired: !demo.Enabled && options.Value.DataRegion != LegalOptions.HomeCountry);
}
