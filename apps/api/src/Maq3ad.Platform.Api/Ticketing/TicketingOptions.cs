using Maq3ad.Platform.Api.Http;

namespace Maq3ad.Platform.Api.Ticketing;

/// <summary>Section <c>Ticketing</c>: the sales policy customers are shown, and the ticket signing key.</summary>
public sealed class TicketingOptions
{
    public const string Section = "Ticketing";

    public int MaxSeatsPerCustomer { get; set; } = 6;

    public int HoldMinutes { get; set; } = 10;

    public int PaymentMinutes { get; set; } = 5;

    public int CancelUntilHoursBefore { get; set; } = 48;

    public decimal FeeRatePercent { get; set; } = 5;

    public int GatesOpenHoursBefore { get; set; } = 3;

    /// <summary>
    /// Signs the QR codes of tickets. Changing it invalidates every code that was printed. In
    /// development a missing key is replaced by a random one that lasts until the next start.
    /// </summary>
    public string? SigningKey { get; set; }

    internal static IEnumerable<string> Check(TicketingOptions options, IHostEnvironment environment)
    {
        if (options.MaxSeatsPerCustomer is < 1 or > 50)
        {
            yield return "Ticketing:MaxSeatsPerCustomer must be between 1 and 50.";
        }

        if (options.HoldMinutes is < 1 or > 60 || options.PaymentMinutes is < 1 or > 60)
        {
            yield return "Ticketing:HoldMinutes and Ticketing:PaymentMinutes must be between 1 and 60.";
        }

        if (options.CancelUntilHoursBefore is < 0 or > 720 || options.GatesOpenHoursBefore is < 0 or > 48)
        {
            yield return "Ticketing:CancelUntilHoursBefore (0-720) or Ticketing:GatesOpenHoursBefore (0-48) is out of range.";
        }

        if (options.FeeRatePercent is < 0 or > 50)
        {
            yield return "Ticketing:FeeRatePercent must be between 0 and 50.";
        }

        if (CheckedOptions.SecretProblem("Ticketing:SigningKey", options.SigningKey, environment) is { } problem)
        {
            yield return problem;
        }
    }
}
