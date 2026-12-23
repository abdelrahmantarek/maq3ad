namespace Maq3ad.Platform.Api.Tests.Core;

/// <summary>
/// Each domain lists its public customer endpoints in a partial file of its own
/// (<c>&lt;Domain&gt;/PublicEndpoints.cs</c>) by adding a static field ending in <c>Endpoints</c>:
/// <code>
/// public static partial class DomainPublicEndpoints
/// {
///     private static readonly string[] MatchesEndpoints = ["GET api/app/v1/matches", …];
/// }
/// </code>
/// </summary>
public static partial class DomainPublicEndpoints
{
    // Computed on use: the fields of other files may be initialised after this one.
    public static IReadOnlyList<string> App =>
        [.. typeof(DomainPublicEndpoints)
            .GetFields(System.Reflection.BindingFlags.Static | System.Reflection.BindingFlags.NonPublic)
            .Where(list => list.Name.EndsWith("Endpoints", StringComparison.Ordinal))
            .SelectMany(list => (string[])list.GetValue(null)!)];
}
