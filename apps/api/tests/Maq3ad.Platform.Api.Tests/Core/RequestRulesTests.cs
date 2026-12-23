using Maq3ad.Platform.Api.Tests.Harness;

namespace Maq3ad.Platform.Api.Tests.Core;

public sealed class RequestRulesTests(TestApp app) : IClassFixture<TestApp>
{
    [Fact]
    public async Task A_write_without_the_client_header_is_refused()
    {
        var visitor = app.Visitor();
        visitor.Http.DefaultRequestHeaders.Remove("X-Maq3ad-Client");

        (await visitor.PostAsync("auth/guest")).ExpectProblem(400, "client_header_required");
        (await visitor.GetAsync("auth/session")).Expect(200);
    }

    [Theory]
    [InlineData("Sec-Fetch-Site", "cross-site")]
    [InlineData("Sec-Fetch-Site", "same-site")]
    [InlineData("Origin", "https://elsewhere.example")]
    [InlineData("Origin", "null")]
    public async Task A_write_from_another_site_is_refused(string header, string value)
    {
        var response = await app.Visitor().SendAsync(HttpMethod.Post, "auth/guest", null, (header, value));

        response.ExpectProblem(403, "cross_site_blocked");
        Assert.False(response.Message.Headers.Contains("Set-Cookie"));
    }

    [Theory]
    [InlineData("http://localhost")]
    [InlineData("http://127.0.0.1:5300")]
    public async Task In_development_every_local_port_is_our_site(string origin)
    {
        var response = await app.Visitor().SendAsync(
            HttpMethod.Post, "auth/guest", null, ("Origin", origin), ("Sec-Fetch-Site", "same-origin"));

        response.Expect(200);
    }

    [Fact]
    public async Task Elsewhere_only_the_configured_origins_are()
    {
        await using var live = await TestApp.StartAsync(settings =>
        {
            settings.Environment = "Production";
            settings.Values["Api:AllowedOrigins:0"] = "https://site.example";
        });

        (await live.Visitor().SendAsync(HttpMethod.Post, "auth/guest", null, ("Origin", "https://site.example"))).Expect(200);
        (await live.Visitor().SendAsync(HttpMethod.Post, "auth/guest", null, ("Origin", "http://localhost:5300")))
            .ExpectProblem(403, "cross_site_blocked");
        (await live.Visitor().SendAsync(HttpMethod.Post, "auth/guest", null, ("Origin", "http://site.example")))
            .ExpectProblem(403, "cross_site_blocked");
    }
}
