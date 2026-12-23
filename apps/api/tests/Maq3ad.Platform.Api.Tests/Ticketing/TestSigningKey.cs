using System.Runtime.CompilerServices;
using System.Security.Cryptography;

namespace Maq3ad.Platform.Api.Tests.Ticketing;

/// <summary>
/// Outside development the application does not start without a ticket signing key. The tests that
/// start it that way get a random one from the environment, as a deployment would.
/// </summary>
internal static class TestSigningKey
{
    [ModuleInitializer]
    internal static void Set() => Environment.SetEnvironmentVariable(
        "Ticketing__SigningKey", Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(32)));
}
