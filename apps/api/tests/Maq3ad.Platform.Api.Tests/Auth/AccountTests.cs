using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Mail;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Auth;

public sealed partial class AccountTests(TestApp app) : IClassFixture<TestApp>
{
    private const string Terms = "2026-12-24.2";

    [Fact]
    public async Task A_guest_becomes_a_member_in_place()
    {
        var browser = app.Visitor();
        var guest = (await browser.PostAsync("auth/guest")).Read<UserResponse>().User;
        var guestCookie = Cookie(browser);

        var member = (await RegisterAsync(browser, "in.place@maq3ad.test", phone: "0100 123 4567")).Read<UserResponse>().User;

        Assert.Equal(guest.Id, member.Id);
        Assert.Equal(("member", "Sara Test", "in.place@maq3ad.test", false, "+201001234567", "en"),
            (member.Kind, member.Name, member.Email, member.EmailVerified, member.Phone, member.Locale));
        // The session is a new one: a cookie that leaked before registration is worth nothing now.
        Assert.NotEqual(guestCookie, Cookie(browser));
        Assert.Equal(member.Id, await WhoAsync(browser));
        Assert.Null(await WhoAsync(WithCookie(guestCookie)));
        (await RegisterAsync(browser, "again@maq3ad.test")).ExpectProblem(409, "already_member");
    }

    [Fact]
    public async Task Registration_needs_no_guest_session()
    {
        var browser = app.Visitor();

        var member = (await RegisterAsync(browser, "direct@maq3ad.test", marketing: true)).Read<UserResponse>().User;

        Assert.True(member.MarketingConsent);
        Assert.Equal(member.Id, await WhoAsync(browser));
        var consents = await app.DbAsync(db => db.ConsentRecords.Where(row => row.UserId == member.Id).ToListAsync());
        Assert.Equal(["adult", "marketing", "terms"], consents.Select(row => row.Kind).Order());
        Assert.All(consents, row => Assert.Equal(("registration", Terms, "en"), (row.Source, row.TextVersion, row.Language)));
    }

    [Fact]
    public async Task Registration_reports_every_wrong_field()
    {
        var response = await app.Visitor().PostAsync("auth/register", new
        {
            name = " ", email = "not-an-address", password = "short", phone = "12", locale = "fr",
            acceptance = new { terms = true, termsVersion = Terms },
        });

        response.ExpectInvalid("name", "required");
        response.ExpectInvalid("email", "invalid_email");
        response.ExpectInvalid("password", "weak_password");
        response.ExpectInvalid("phone", "invalid_phone");
        response.ExpectInvalid("locale", "invalid");
        (await app.Visitor().PostAsync("auth/register", new { name = "A", email = "a@maq3ad.test", password = "abcdefg1", locale = "ar" }))
            .ExpectInvalid("acceptance", "required");
    }

    [Fact]
    public async Task AC2_registration_needs_the_current_terms()
    {
        var old = await RegisterAsync(app.Visitor(), "old.terms@maq3ad.test", termsVersion: "2025-01");
        Assert.Equal(Terms, old.ExpectProblem(409, "terms_outdated").Params!["current"].GetString());
        (await RegisterAsync(app.Visitor(), "old.terms@maq3ad.test", terms: false)).ExpectInvalid("acceptance.terms", "must_accept");

        Assert.Empty(await app.FindTextAsync("old.terms@"));
    }

    [Fact]
    public async Task One_address_is_one_account_even_when_registered_in_parallel()
    {
        var browsers = Enumerable.Range(0, 6).Select(_ => app.Visitor()).ToArray();

        var responses = await TestApp.RaceAsync(browsers.Length, index =>
            RegisterAsync(browsers[index], index % 2 == 0 ? "race@maq3ad.test" : "RACE@maq3ad.test"));

        Assert.Single(responses, response => response.Status == 200);
        Assert.All(responses.Where(response => response.Status != 200), response => response.ExpectProblem(409, "email_taken"));
        (await RegisterAsync(app.Visitor(), (await app.StaffAsync()).Email)).ExpectProblem(409, "email_taken");
    }

    [Fact]
    public async Task A_double_click_registers_a_guest_once()
    {
        var browser = await app.GuestAsync();

        var responses = await TestApp.RaceAsync(4, _ => RegisterAsync(browser, $"double@maq3ad.test"));

        Assert.Single(responses, response => response.Status == 200);
        Assert.Equal(2, await app.DbAsync(db => db.ConsentRecords.CountAsync(row => row.UserId == browser.UserId)));
    }

    [Fact]
    public async Task Signing_in_takes_the_guests_bookings_along_and_signing_out_ends_the_session()
    {
        var member = await app.MemberAsync();
        var browser = app.Visitor();
        var guest = (await browser.PostAsync("auth/guest")).Read<UserResponse>().User;

        var signedIn = (await LoginAsync(browser, member.Email)).Read<UserResponse>().User;

        Assert.Equal(member.UserId, signedIn.Id);
        Assert.Equal(member.UserId, await app.DbAsync(db =>
            db.Users.Where(user => user.Id == guest.Id).Select(user => user.MergedIntoId!.Value).SingleAsync()));
        Assert.NotNull(await app.DbAsync(db => db.Users.Where(user => user.Id == member.UserId).Select(user => user.LastLoginAt).SingleAsync()));

        var cookie = Cookie(browser);
        var signedOut = await browser.PostAsync("auth/logout");
        signedOut.Expect(204);
        Assert.Contains("mq_session=;", Assert.Single(signedOut.Message.Headers.GetValues("Set-Cookie")));
        Assert.Null(await WhoAsync(browser));
        // Signed out on the server, not only in this browser.
        Assert.Null(await WhoAsync(WithCookie(cookie)));
        Assert.Equal(member.UserId, await WhoAsync(member));
        (await app.Visitor().PostAsync("auth/logout")).Expect(204);
    }

    [Fact]
    public async Task Wrong_passwords_and_unknown_addresses_get_the_same_answer()
    {
        var member = await app.MemberAsync();

        var wrong = (await LoginAsync(app.Visitor(), member.Email, "wrong-1")).ExpectProblem(401, "invalid_credentials");
        var unknown = (await LoginAsync(app.Visitor(), "nobody@maq3ad.test")).ExpectProblem(401, "invalid_credentials");
        var staff = (await LoginAsync(app.Visitor(), (await app.StaffAsync()).Email)).ExpectProblem(401, "invalid_credentials");

        Assert.Equal(wrong.Message, unknown.Message);
        Assert.Equal(wrong.Message, staff.Message);
    }

    [Fact]
    public async Task Recovery_works_once_and_signs_out_everywhere()
    {
        var member = await app.MemberAsync("recover@maq3ad.test");
        (await app.Visitor().PostAsync("auth/password/forgot", new { email = " Recover@maq3ad.test " })).Expect(202);
        var (userId, token) = LinkFrom(Mail("recover@maq3ad.test", "resetPassword"));
        Assert.Equal(member.UserId, userId);
        Assert.Empty(await app.FindTextAsync(token));
        var calendar = await CalendarAsync(member);

        (await app.Visitor().PostAsync("auth/password/reset", new { userId, token, newPassword = "weak" })).ExpectInvalid("newPassword", "weak_password");
        (await app.Visitor().PostAsync("auth/password/reset", new { userId = Guid.NewGuid(), token, newPassword = "brand-new-2" }))
            .ExpectProblem(400, "invalid_token");
        (await app.Visitor().PostAsync("auth/password/reset", new { userId, token, newPassword = "brand-new-2" })).Expect(204);
        (await app.Visitor().PostAsync("auth/password/reset", new { userId, token, newPassword = "brand-new-3" })).ExpectProblem(400, "invalid_token");
        (await app.Visitor().GetAsync(calendar)).ExpectProblem(404, "not_found");

        Assert.Null(await WhoAsync(member));
        (await LoginAsync(app.Visitor(), "recover@maq3ad.test")).ExpectProblem(401, "invalid_credentials");
        (await LoginAsync(app.Visitor(), "recover@maq3ad.test", "brand-new-2")).Expect(200);
    }

    [Fact]
    public async Task Recovery_links_expire_and_only_the_latest_works()
    {
        await app.MemberAsync("expire@maq3ad.test");
        async Task<(Guid, string)> Ask()
        {
            (await app.Visitor().PostAsync("auth/password/forgot", new { email = "expire@maq3ad.test" })).Expect(202);
            return LinkFrom(Mail("expire@maq3ad.test", "resetPassword"));
        }

        var first = await Ask();
        // Within a minute nothing new is sent.
        Assert.Equal(first, await Ask());
        app.Clock.Advance(TimeSpan.FromMinutes(2));
        var second = await Ask();
        Assert.NotEqual(first, second);
        (await ResetAsync(first)).ExpectProblem(400, "invalid_token");

        app.Clock.Advance(TimeSpan.FromMinutes(61));
        (await ResetAsync(second)).ExpectProblem(400, "invalid_token");
    }

    [Fact]
    public async Task Recovery_never_tells_whether_an_address_is_known()
    {
        var staff = await app.StaffAsync();

        foreach (var email in new[] { "nobody@maq3ad.test", staff.Email, "nonsense" })
        {
            var response = await app.Visitor().PostAsync("auth/password/forgot", new { email });
            response.Expect(202);
            Assert.Empty(response.Bytes);
        }

        Assert.Empty(Mailbox.Read(staff.Email));
    }

    [Fact]
    public async Task An_address_is_confirmed_with_its_link()
    {
        var browser = app.Visitor();
        (await RegisterAsync(browser, "confirm@maq3ad.test")).Expect(200);
        var (userId, token) = LinkFrom(Mail("confirm@maq3ad.test", "verifyEmail"));

        (await app.Visitor().PostAsync("auth/email/verify", new { userId, token = "x" })).ExpectProblem(400, "invalid_token");
        (await app.Visitor().PostAsync("auth/email/verify", new { userId, token })).Expect(204);
        (await app.Visitor().PostAsync("auth/email/verify", new { userId, token })).Expect(204);

        Assert.True((await browser.GetAsync("auth/session")).Read<SessionInfo>().User!.EmailVerified);
        app.Clock.Advance(TimeSpan.FromMinutes(2));
        (await browser.PostAsync("auth/email/resend")).Expect(202);
        Assert.Single(Mailbox.Read("confirm@maq3ad.test"));
        (await app.Visitor().PostAsync("auth/email/resend")).ExpectProblem(401, "unauthenticated");
    }

    [Fact]
    public async Task Profile_changes_keep_what_was_not_sent()
    {
        var member = await app.MemberAsync(name: "Before", phone: "+201001234567");

        var renamed = (await member.PatchAsync("me", new { name = " After " })).Read<UserResponse>().User;
        Assert.Equal(("After", "+201001234567", "ar"), (renamed.Name, renamed.Phone, renamed.Locale));
        var cleared = (await member.PatchAsync("me", new { phone = (string?)null, locale = "en" })).Read<UserResponse>().User;
        Assert.Equal(("After", null, "en"), (cleared.Name, cleared.Phone, cleared.Locale));

        (await member.PatchAsync("me", new { name = "", phone = "x", locale = "de" })).ExpectInvalid("name", "required");
        (await app.Visitor().PatchAsync("me", new { name = "X" })).ExpectProblem(401, "unauthenticated");
    }

    [Fact]
    public async Task AC2_marketing_can_be_given_and_withdrawn_and_each_time_is_recorded()
    {
        var member = await app.MemberAsync();

        Assert.True((await member.PatchAsync("me", new { marketingConsent = true })).Read<UserResponse>().User.MarketingConsent);
        Assert.True((await member.PatchAsync("me", new { marketingConsent = true })).Read<UserResponse>().User.MarketingConsent);
        Assert.False((await member.PatchAsync("me", new { marketingConsent = false })).Read<UserResponse>().User.MarketingConsent);

        var history = await app.DbAsync(db => db.ConsentRecords.Where(row => row.UserId == member.UserId)
            .OrderBy(row => row.At).ThenBy(row => row.Id).Select(row => row.Granted).ToListAsync());
        Assert.Equal([true, false], history);
    }

    [Fact]
    public async Task A_new_password_signs_out_every_other_browser()
    {
        var member = await app.MemberAsync();
        var other = app.Visitor();
        (await LoginAsync(other, member.Email)).Expect(200);
        var (copied, calendar) = (Cookie(member), await CalendarAsync(member));

        (await member.PostAsync("me/password", new { currentPassword = "wrong-1", newPassword = "brand-new-2" })).ExpectProblem(401, "invalid_credentials");
        (await member.PostAsync("me/password", new { currentPassword = TestClient.Password, newPassword = "weak" })).ExpectInvalid("newPassword");
        (await member.PostAsync("me/password", new { currentPassword = TestClient.Password, newPassword = "brand-new-2" })).Expect(204);

        Assert.Equal(member.UserId, await WhoAsync(member));
        Assert.Null(await WhoAsync(other));
        // Whoever copied this browser's cookie before is out as well.
        Assert.NotEqual(copied, Cookie(member));
        Assert.Null(await WhoAsync(WithCookie(copied)));
        (await app.Visitor().GetAsync(calendar)).ExpectProblem(404, "not_found");
        (await LoginAsync(app.Visitor(), member.Email, "brand-new-2")).Expect(200);
        (await (await app.GuestAsync()).PostAsync("me/password", new { currentPassword = "a", newPassword = "brand-new-2" }))
            .ExpectProblem(403, "forbidden");
    }

    [Fact]
    public async Task AC6_the_export_is_a_download_with_everything()
    {
        var browser = app.Visitor();
        (await RegisterAsync(browser, "export@maq3ad.test", phone: "+201001234567")).Expect(200);

        var response = await browser.GetAsync("me/export");

        response.Expect(200);
        Assert.Matches("^maq3ad-data-\\d{4}-\\d\\d-\\d\\d\\.json$", response.Message.Content.Headers.ContentDisposition!.FileName!.Trim('"'));
        var account = response.Json.GetProperty("account");
        Assert.Equal("export@maq3ad.test", account.GetProperty("profile").GetProperty("email").GetString());
        Assert.Equal(2, account.GetProperty("consents").GetArrayLength());
        Assert.Equal(JsonValueKind.Array, response.Json.GetProperty("payments").ValueKind);
        (await (await app.GuestAsync()).GetAsync("me/export")).Expect(200);
        (await app.Visitor().GetAsync("me/export")).ExpectProblem(401, "unauthenticated");
    }

    [Fact]
    public async Task AC4_an_account_is_deleted_at_once_and_completely()
    {
        var browser = app.Visitor();
        (await RegisterAsync(browser, "forget.me@maq3ad.test", name: "Forgetful Person", phone: "+201007776665")).Expect(200);

        var preview = (await browser.GetAsync("me/deletion-preview")).Json;
        Assert.Equal((0, 0, "SAR"), (preview.GetProperty("items").GetArrayLength(), preview.GetProperty("totalRefundMinor").GetInt32(), preview.GetProperty("currency").GetString()));

        (await browser.DeleteAsync("me", new { confirm = "yes", password = "abcdefg1" })).ExpectInvalid("confirm");
        (await browser.DeleteAsync("me", new { confirm = "DELETE" })).ExpectProblem(400, "password_required");
        (await browser.DeleteAsync("me", new { confirm = "DELETE", password = "wrong-1" })).ExpectProblem(401, "invalid_credentials");
        (await browser.DeleteAsync("me", new { confirm = "DELETE", password = TestClient.Password })).Expect(204);

        foreach (var trace in new[] { "forget.me", "Forgetful", "1007776665" })
        {
            Assert.Empty(await app.FindTextAsync(trace));
        }

        Assert.Empty(Mailbox.Read("forget.me@maq3ad.test"));
        Assert.Null(await WhoAsync(browser));
        (await LoginAsync(app.Visitor(), "forget.me@maq3ad.test")).ExpectProblem(401, "invalid_credentials");
    }

    [Fact]
    public async Task A_guest_deletes_the_account_without_a_password()
    {
        var guest = await app.GuestAsync();

        (await guest.DeleteAsync("me", new { confirm = "DELETE" })).Expect(204);

        Assert.Null(await WhoAsync(guest));
    }

    [Fact]
    public async Task AC1_demo_mode_never_stores_what_was_typed()
    {
        await using var demo = await TestApp.StartAsync(settings => settings.Values["Demo:Enabled"] = "true");
        var browser = demo.Visitor();

        (await RegisterAsync(browser, "real.person@gmail.test.com", name: "Realname")).ExpectProblem(422, "demo_email_only");
        var member = (await RegisterAsync(browser, "sample@example.com", name: "Realname", phone: "+201001234567")).Read<UserResponse>().User;
        Assert.Contains(member.Name, new[] { "Guest", "Visitor", "Fan", "Player" });
        var changed = (await browser.PatchAsync("me", new { name = "Realname", phone = "+201001234567" })).Read<UserResponse>().User;
        Assert.StartsWith("+447700900", changed.Phone);

        foreach (var trace in new[] { "real.person", "Realname", "1001234567" })
        {
            Assert.Empty(await demo.FindTextAsync(trace));
        }
    }

    private DevMailbox Mailbox => app.Services.GetRequiredService<DevMailbox>();

    private static Task<ApiResponse> RegisterAsync(
        TestClient browser, string email, string name = "Sara Test", string? phone = null, bool marketing = false,
        bool terms = true, string termsVersion = Terms) =>
        browser.PostAsync("auth/register", new
        {
            name, email, password = TestClient.Password, phone, locale = "en", marketingConsent = marketing,
            acceptance = new { terms, termsVersion },
        });

    private static Task<ApiResponse> LoginAsync(TestClient browser, string email, string password = TestClient.Password) =>
        browser.PostAsync("auth/login", new { email, password });

    private Task<ApiResponse> ResetAsync((Guid UserId, string Token) link) =>
        app.Visitor().PostAsync("auth/password/reset", new { link.UserId, link.Token, newPassword = "brand-new-2" });

    private static async Task<Guid?> WhoAsync(TestClient browser) =>
        (await browser.GetAsync("auth/session")).Read<SessionInfo>().User?.Id;

    /// <summary>The path of a new subscription, which works.</summary>
    private async Task<string> CalendarAsync(TestClient browser)
    {
        var path = new Uri((await browser.PostAsync("me/calendar-feed")).Json.GetProperty("url").GetString()!).AbsolutePath;
        (await app.Visitor().GetAsync(path)).Expect(200);
        return path;
    }

    private static string Cookie(TestClient browser) => browser.Cookies.GetAllCookies()["mq_session"]!.Value;

    private TestClient WithCookie(string value)
    {
        var browser = app.Visitor();
        browser.Cookies.Add(new Cookie("mq_session", value, "/", "localhost"));
        return browser;
    }

    private string Mail(string to, string kind) => Mailbox.Read(to).First(mail => mail.Kind == kind).Text;

    private static (Guid UserId, string Token) LinkFrom(string text)
    {
        var match = Link().Match(text);
        Assert.True(match.Success, text);
        return (Guid.Parse(match.Groups["user"].Value), match.Groups["token"].Value);
    }

    [GeneratedRegex("^http://localhost:5300/(ar|en)/(reset-password|verify-email)#userId=(?<user>[0-9a-f-]{36})&token=(?<token>[A-Za-z0-9_-]{43})$", RegexOptions.Multiline)]
    private static partial Regex Link();
}
