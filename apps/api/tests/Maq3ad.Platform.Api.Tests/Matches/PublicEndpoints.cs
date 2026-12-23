namespace Maq3ad.Platform.Api.Tests.Core;

public static partial class DomainPublicEndpoints
{
    private static readonly string[] MatchesEndpoints =
    [
        "GET api/app/v1/matches",
        "GET api/app/v1/matches/{slug}",
        "GET api/app/v1/teams",
        "GET api/app/v1/competitions",
        "GET api/app/v1/stadiums/{slug}/layout",
    ];
}
