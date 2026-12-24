using System.Net.Http.Headers;
using System.Text;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Tests.Harness;

namespace Maq3ad.Platform.Api.Tests.Core;

/// <summary>Characters nobody types on purpose are a mistake of the caller, not a failure of the server.</summary>
public sealed class PlainTextTests(SeededTestApp app) : IClassFixture<SeededTestApp>
{
    private const string Nul = "\\u0000";
    private const string Override = "\\u202E";

    [Theory]
    [InlineData("منى Example", true, true)]
    [InlineData("م. منى \u200F(المعادي)\u200E", true, true)]
    [InlineData("👩‍👩‍👧 الأهلًا", true, true)]
    [InlineData("two\nlines", false, true)]
    [InlineData("two\r\nlines", false, false)]
    [InlineData("a\tb", false, false)]
    [InlineData("a\u2028b", false, false)]
    [InlineData("a\0b", false, false)]
    [InlineData("a\u001Bb", false, false)]
    [InlineData("a\u0085b", false, false)]
    [InlineData("a\u202Eb", false, false)]
    [InlineData("a\u2066b", false, false)]
    [InlineData(null, true, true)]
    public void Fields_take_visible_text_and_text_areas_new_lines(string? text, bool line, bool lines)
    {
        Assert.Equal(line, !new InputChecks().OptionalText(text, "name", 80).Failed(out _));
        Assert.Equal(lines, !new InputChecks().OptionalText(text, "note", 80, lines: true).Failed(out _));
        Assert.Equal(line && text is not null, !new InputChecks().Text(text, "name", 80).Failed(out _));
        // Around the text they are trimmed away with the spaces.
        Assert.False(new InputChecks().Text(" Mona\r\n", "name", 80).Failed(out _));
    }

    [Theory]
    [InlineData("mona@maq3ad.test", true)]
    [InlineData("mo\0na@maq3ad.test", false)]
    [InlineData("mo\u200Bna@maq3ad.test", false)]
    [InlineData("mo\u202Ena@maq3ad.test", false)]
    public void Addresses_have_no_invisible_characters(string email, bool accepted) =>
        Assert.Equal(accepted, Emails.Clean(email) is not null);

    [Theory]
    [InlineData("auth/login", """{"email":"a#@maq3ad.test","password":"correct-horse-1"}""", "email")]
    [InlineData("auth/login", """{"email":"a@maq3ad.test","password":"correct#-horse-1"}""", "password")]
    [InlineData("auth/register", """{"name":"Mo#na","email":"m@maq3ad.test","password":"correct-horse-1","locale":"en","acceptance":{"terms":true,"termsVersion":"2026-12-24.2"}}""", "name")]
    [InlineData("auth/register", """{"name":"Mona","email":"m#@maq3ad.test","password":"correct-horse-1","locale":"en","acceptance":{"terms":true,"termsVersion":"2026-12-24.2"}}""", "email")]
    [InlineData("auth/password/forgot", """{"email":"a#@maq3ad.test"}""", "email")]
    [InlineData("ticket-orders", """{"contact":{"name":"Mo#na","phone":"+201001234567"}}""", "contact.name")]
    [InlineData("pitch-bookings/6e0f2a52-6f5c-4f0e-9d0c-0d6a3c1f7a11/checkout", """{"contact":{"name":"Mona","phone":"+201001234567"},"note":"a#b"}""", "note")]
    public async Task Broken_texts_in_a_body_are_refused_by_field(string path, string body, string field)
    {
        var guest = await app.GuestAsync();
        foreach (var character in new[] { Nul, Override })
        {
            (await SendAsync(guest, HttpMethod.Post, path, body.Replace("#", character))).ExpectInvalid(field, "invalid");
        }
    }

    [Theory]
    [InlineData(Nul)]
    [InlineData(Override)]
    [InlineData("\\n")]
    public async Task A_name_in_the_profile_is_one_visible_line(string character)
    {
        var member = await app.MemberAsync();

        (await SendAsync(member, HttpMethod.Patch, "me", $$"""{"name":"Mo{{character}}na"}""")).ExpectInvalid("name", "invalid");

        Assert.Equal("Test Member", (await member.GetAsync("auth/session")).Json.GetProperty("user").GetProperty("name").GetString());
    }

    [Theory]
    [InlineData("customers/search")]
    [InlineData("ticket-orders/search")]
    [InlineData("pitch-bookings/search")]
    public async Task Broken_searches_in_the_panel_are_refused(string path)
    {
        var staff = await app.StaffAsync();

        (await SendAsync(staff, HttpMethod.Post, path, $$"""{"q":"a{{Nul}}b"}""")).ExpectInvalid("q", "invalid");
        (await SendAsync(staff, HttpMethod.Post, path, """{"q":"a b"}""")).Expect(200);
    }

    [Theory]
    [InlineData("pitches?q=a%00b", "q")]
    [InlineData("pitches?sport=%00", "sport")]
    [InlineData("pitches?q=a%E2%80%AEb", "q")]
    [InlineData("matches?team=%00", "team")]
    public async Task Broken_texts_in_the_address_are_refused(string path, string field) =>
        (await app.Visitor().GetAsync(path)).ExpectInvalid(field, "invalid");

    [Fact]
    public async Task Half_a_character_is_refused_too() =>
        (await SendAsync(await app.GuestAsync(), HttpMethod.Post, "auth/login", """{"email":"a\ud800@maq3ad.test","password":"x"}""")).Expect(400);

    /// <summary>The body as written here: the usual serializer would not produce it.</summary>
    private static async Task<ApiResponse> SendAsync(TestClient client, HttpMethod method, string path, string json)
    {
        using var request = new HttpRequestMessage(method, path)
        {
            Content = new StringContent(json, Encoding.UTF8, new MediaTypeHeaderValue("application/json")),
        };
        var response = await client.Http.SendAsync(request);
        return new ApiResponse(response, await response.Content.ReadAsByteArrayAsync());
    }
}
