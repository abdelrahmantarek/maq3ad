namespace Maq3ad.Platform.Api.Auth;

/// <summary>
/// What somebody looks for in the log after an attack. The name also starts the message, and neither ever changes:
/// searches and alerts are built on them. They carry the id of the account at most, never an address or a name.
/// </summary>
internal static class SecurityEvents
{
    /// <summary>A sign-in, or the confirmation of a sensitive step, with a password that was not accepted.</summary>
    public static readonly EventId PasswordRefused = new(4001, nameof(PasswordRefused));

    /// <summary>The fifth wrong password in a row paused an account.</summary>
    public static readonly EventId AccountPaused = new(4002, nameof(AccountPaused));
}
