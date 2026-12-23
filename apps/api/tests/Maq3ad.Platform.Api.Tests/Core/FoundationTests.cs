using System.Text.RegularExpressions;
using Maq3ad.Platform.Api.Tests.Harness;

namespace Maq3ad.Platform.Api.Tests.Core;

public sealed class FoundationTests(ProbeApp app) : IClassFixture<ProbeApp>
{
    [Fact]
    public async Task Health_answers_and_ready_checks_the_database()
    {
        var visitor = app.Visitor();

        Assert.Equal("ok", (await visitor.GetAsync("/api/health")).Json.GetProperty("status").GetString());
        Assert.Equal("ready", (await visitor.GetAsync("/api/health/ready")).Json.GetProperty("status").GetString());
    }

    [Fact]
    public async Task Ready_reports_a_missing_database_without_details()
    {
        await using var broken = await TestApp.StartAsync(settings =>
            settings.Values["ConnectionStrings:Platform"] = "Host=127.0.0.1;Port=1;Database=none;Username=none;Timeout=1");

        (await broken.Visitor().GetAsync("/api/health")).Expect(200);
        (await broken.Visitor().GetAsync("/api/health/ready")).ExpectProblem(503, "unavailable");
    }

    [Fact]
    public async Task Problems_follow_the_contract_in_both_languages()
    {
        var visitor = app.Visitor();

        var english = await visitor.GetAsync("probe/error");
        Assert.Equal("The limit is 6 seats.", english.ExpectProblem(422, "probe_too_many").Message);
        Assert.Equal(6, english.Json.GetProperty("params").GetProperty("max").GetInt32());
        Assert.False(english.Json.TryGetProperty("errors", out _));

        var arabic = await visitor.SendAsync(HttpMethod.Get, "probe/error", null, ("Accept-Language", "fr, ar-EG;q=0.9"));
        Assert.Equal("الحد 6 مقاعد.", arabic.ExpectProblem(422, "probe_too_many").Message);
        Assert.Contains("الحد 6 مقاعد.", arabic.Body);

        var unspecified = await visitor.SendAsync(HttpMethod.Get, "probe/error", null, ("Accept-Language", "fr"));
        Assert.Equal("الحد 6 مقاعد.", unspecified.ExpectProblem(422, "probe_too_many").Message);
    }

    [Fact]
    public async Task Unknown_addresses_and_methods_are_problems_too()
    {
        (await app.Visitor().GetAsync("nothing/here")).ExpectProblem(404, "not_found");
        (await app.Visitor().GetAsync("probe/input")).ExpectProblem(405, "method_not_allowed");
    }

    [Fact]
    public async Task A_crash_says_nothing_about_its_cause()
    {
        var response = await app.Visitor().GetAsync("probe/crash");

        response.ExpectProblem(500, "internal_error");
        Assert.DoesNotContain("secret detail", response.Body);
    }

    [Fact]
    public async Task Input_errors_name_every_field()
    {
        var response = await app.Visitor().PostAsync("probe/input", new
        {
            name = "far too long", slots = 9, contact = new { name = "A" }, startsAt = "2027-01-22T18:00:00Z",
        });

        response.ExpectInvalid("name", "too_long");
        response.ExpectInvalid("slots", "out_of_range");
        response.ExpectInvalid("contact.phone", "required");
    }

    [Theory]
    [InlineData("""{"name":"A","slots":1,"contact":{"name":"A","phone":"1"},"startsAt":"2027-01-22T18:00:00"}""", "startsAt")]
    [InlineData("""{"name":"A","slots":"one","contact":{"name":"A","phone":"1"},"startsAt":"2027-01-22T18:00:00Z"}""", "slots")]
    public async Task Values_that_cannot_be_read_name_their_field(string json, string field)
    {
        using var content = new StringContent(json, System.Text.Encoding.UTF8, "application/json");
        var message = await app.Visitor().Http.PostAsync("probe/input", content);

        new ApiResponse(message, await message.Content.ReadAsByteArrayAsync()).ExpectInvalid(field, "invalid");
    }

    [Fact]
    public async Task Broken_json_and_other_formats_are_refused()
    {
        var http = app.Visitor().Http;
        using var broken = new StringContent("{", System.Text.Encoding.UTF8, "application/json");
        using var form = new FormUrlEncodedContent([new("name", "A")]);

        Assert.Equal(400, (int)(await http.PostAsync("probe/input", broken)).StatusCode);
        Assert.Equal(415, (int)(await http.PostAsync("probe/input", form)).StatusCode);
        Assert.Equal(415, (int)(await http.PostAsync("probe/input", null)).StatusCode);
    }

    [Fact]
    public async Task Json_uses_utc_instants_and_explicit_nulls()
    {
        var response = await app.Visitor().PostAsync("probe/input", new
        {
            name = "A", slots = 1, contact = new { name = "A", phone = "1" }, startsAt = "2027-01-22T20:00:00+02:00",
        });

        response.Expect(200);
        Assert.Contains("\"startsAt\":\"2027-01-22T18:00:00Z\"", response.Body);
        Assert.Contains("\"note\":null", response.Body);
        Assert.Matches(
            new Regex("^\\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d:\\d\\d(\\.\\d{1,3})?Z$"),
            (await app.Visitor().GetAsync("auth/session")).Json.GetProperty("serverTime").GetString()!);
    }

    [Fact]
    public async Task A_client_that_has_the_revision_gets_304()
    {
        var first = await app.Visitor().GetAsync("probe/polled");
        first.Expect(200);
        var tag = first.Message.Headers.ETag!.ToString();

        var again = await app.Visitor().SendAsync(HttpMethod.Get, "probe/polled", null, ("If-None-Match", tag));
        again.Expect(304);
        Assert.Empty(again.Bytes);
        (await app.Visitor().SendAsync(HttpMethod.Get, "probe/polled", null, ("If-None-Match", "\"rev-6\""))).Expect(200);
    }

    [Fact]
    public async Task Every_response_carries_the_security_headers()
    {
        foreach (var path in new[] { "auth/session", "nothing/here", "probe/crash", "/api/health" })
        {
            var headers = (await app.Visitor().GetAsync(path)).Message.Headers;

            Assert.Equal("nosniff", headers.GetValues("X-Content-Type-Options").Single());
            Assert.Equal("DENY", headers.GetValues("X-Frame-Options").Single());
            Assert.Equal("no-referrer", headers.GetValues("Referrer-Policy").Single());
            Assert.Contains("frame-ancestors 'none'", headers.GetValues("Content-Security-Policy").Single());
            Assert.True(headers.CacheControl?.NoStore);
            Assert.False(headers.Contains("Server"));
        }
    }
}
