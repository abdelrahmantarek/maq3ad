using Maq3ad.Platform.Api.Http;

namespace Maq3ad.Platform.Api.Panel;

/// <summary>Section <c>Panel</c>: how staff sign in.</summary>
public sealed class PanelOptions
{
    public const string Section = "Panel";

    /// <summary>
    /// Encrypts the two-factor secrets in the database. Losing or changing it means every staff
    /// member sets up two-factor again, so keep it with the other production secrets.
    /// </summary>
    public string TwoFactorKey { get; set; } = "";

    /// <summary>The name authenticator apps show above the code.</summary>
    public string Issuer { get; set; } = "Maq3ad";

    /// <summary>How long a password that was handed over can be used to sign in.</summary>
    public int TemporaryPasswordHours { get; set; } = 72;

    internal static IEnumerable<string> Check(PanelOptions options, IHostEnvironment environment)
    {
        if (CheckedOptions.SecretProblem($"{Section}:{nameof(TwoFactorKey)}", options.TwoFactorKey, environment) is { } problem)
        {
            yield return problem;
        }

        if (string.IsNullOrWhiteSpace(options.Issuer) || options.Issuer.Contains(':'))
        {
            yield return $"{Section}:{nameof(Issuer)} must be a name without a colon.";
        }

        if (options.TemporaryPasswordHours is < 1 or > 168)
        {
            yield return $"{Section}:{nameof(TemporaryPasswordHours)} must be between 1 and 168.";
        }
    }
}
