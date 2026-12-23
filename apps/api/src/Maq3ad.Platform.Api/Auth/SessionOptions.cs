namespace Maq3ad.Platform.Api.Auth;

/// <summary>Section <c>Sessions</c>: how long a sign-in lasts.</summary>
public sealed class SessionOptions
{
    public const string Section = "Sessions";

    /// <summary>Customers stay signed in this long after their last visit.</summary>
    public int CustomerDays { get; set; } = 30;

    /// <summary>Staff sign in again after this many hours, however active they are.</summary>
    public int PanelHours { get; set; } = 12;

    /// <summary>Time to enter the second factor after the password.</summary>
    public int PendingMinutes { get; set; } = 10;

    internal static IEnumerable<string> Check(SessionOptions options, IHostEnvironment environment)
    {
        if (options.CustomerDays is < 1 or > 90 || options.PanelHours is < 1 or > 24 || options.PendingMinutes is < 1 or > 30)
        {
            yield return "Sessions: CustomerDays must be 1-90, PanelHours 1-24 and PendingMinutes 1-30.";
        }
    }
}
