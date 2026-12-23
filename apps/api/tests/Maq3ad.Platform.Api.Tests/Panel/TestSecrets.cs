using System.Runtime.CompilerServices;

namespace Maq3ad.Platform.Api.Tests.Panel;

/// <summary>
/// Outside development the application refuses to start without the panel's key, and some tests
/// start it that way. The value only ever encrypts secrets in throw-away databases.
/// </summary>
internal static class TestSecrets
{
    [ModuleInitializer]
    internal static void Provide() =>
        Environment.SetEnvironmentVariable("Panel__TwoFactorKey", "tests-only-7f3a9c51e8d24b60a1c7e5f29b8d4036");
}
