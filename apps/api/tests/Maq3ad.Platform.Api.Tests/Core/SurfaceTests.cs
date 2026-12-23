using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Core;

public sealed class SurfaceTests(TestApp app) : IClassFixture<TestApp>
{
    /// <summary>
    /// The customer endpoints that need no session. A new public endpoint has to be added here on
    /// purpose; forgetting a policy makes this test fail instead of opening a hole.
    /// </summary>
    private static readonly string[] PublicApp =
    [
        "GET api/app/v1/auth/session",
        "POST api/app/v1/auth/guest",
        "POST api/app/v1/auth/register",
        "POST api/app/v1/auth/login",
        "POST api/app/v1/auth/logout",
        "POST api/app/v1/auth/password/forgot",
        "POST api/app/v1/auth/password/reset",
        "POST api/app/v1/auth/email/verify",
        "GET api/app/v1/calendar/{token}.ics",
    ];

    [Fact]
    public void No_endpoint_is_public_by_accident()
    {
        var open = Endpoints(app)
            .Where(endpoint => endpoint.Metadata.GetMetadata<IAllowAnonymous>() is not null)
            .SelectMany(Describe)
            .Where(route => route.Contains(" api/app/v1/", StringComparison.Ordinal))
            .Except(PublicApp)
            .Except(DomainPublicEndpoints.App)
            .ToList();

        Assert.True(open.Count == 0, $"Public without being listed: {string.Join(", ", open)}");
    }

    [Fact]
    public void Every_other_endpoint_names_the_policy_of_its_surface()
    {
        foreach (var endpoint in Endpoints(app).Where(endpoint => endpoint.Metadata.GetMetadata<IAllowAnonymous>() is null))
        {
            var policies = endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>().Select(data => data.Policy).ToList();
            var expected = endpoint.RoutePattern.RawText!.StartsWith("api/panel/", StringComparison.Ordinal)
                ? Policies.Staff
                : Policies.Customer;
            Assert.Contains(expected, policies);
        }
    }

    [Fact]
    public void The_panel_is_public_only_where_staff_sign_in()
    {
        var open = Endpoints(app)
            .Where(endpoint => endpoint.Metadata.GetMetadata<IAllowAnonymous>() is not null)
            .SelectMany(Describe)
            .Where(route => route.Contains(" api/panel/v1/", StringComparison.Ordinal));

        Assert.All(open, route => Assert.Contains(" api/panel/v1/auth/", route));
    }

    [Fact]
    public async Task A_surface_that_is_not_enabled_does_not_exist()
    {
        await using var panelOnly = await TestApp.StartAsync(settings =>
        {
            settings.Environment = "Production";
            settings.Values["Api:Surfaces:0"] = "panel";
            settings.Values["Api:Surfaces:1"] = "panel";
        });

        Assert.DoesNotContain(Endpoints(panelOnly), endpoint => endpoint.RoutePattern.RawText!.StartsWith("api/app/", StringComparison.Ordinal));
        (await panelOnly.Visitor().GetAsync("auth/session")).ExpectProblem(404, "not_found");
    }

    [Fact]
    public async Task AC9_development_helpers_do_not_exist_outside_development()
    {
        await using var live = await TestApp.StartAsync(settings => settings.Environment = "Production");

        Assert.DoesNotContain(Endpoints(live), endpoint => endpoint.RoutePattern.RawText!.Contains("api/dev", StringComparison.Ordinal));
        (await live.Visitor().GetAsync("/api/dev/mailbox")).ExpectProblem(404, "not_found");
    }

    private static List<RouteEndpoint> Endpoints(TestApp app) =>
        [.. app.Services.GetServices<EndpointDataSource>().SelectMany(source => source.Endpoints).OfType<RouteEndpoint>()
            .DistinctBy(endpoint => (endpoint.DisplayName, endpoint.RoutePattern.RawText))];

    private static IEnumerable<string> Describe(RouteEndpoint endpoint) =>
        (endpoint.Metadata.GetMetadata<IHttpMethodMetadata>()?.HttpMethods ?? ["*"])
            .Select(method => $"{method} {endpoint.RoutePattern.RawText}");
}
