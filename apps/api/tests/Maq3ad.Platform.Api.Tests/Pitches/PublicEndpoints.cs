namespace Maq3ad.Platform.Api.Tests.Core;

public static partial class DomainPublicEndpoints
{
    private static readonly string[] PitchesEndpoints =
    [
        "GET api/app/v1/areas",
        "GET api/app/v1/pitches",
        "GET api/app/v1/pitches/{slug}",
        "GET api/app/v1/pitches/{id:guid}/availability",
    ];
}
