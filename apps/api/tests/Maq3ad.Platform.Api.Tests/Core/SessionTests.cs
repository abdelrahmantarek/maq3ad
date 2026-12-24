using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Core;

public sealed class SessionTests(ProbeApp app) : IClassFixture<ProbeApp>
{
    [Fact]
    public async Task Looking_around_creates_no_session()
    {
        var visitor = app.Visitor();

        var response = await visitor.GetAsync("auth/session");
        var session = response.Read<SessionInfo>();

        Assert.Null(session.User);
        Assert.False(session.Demo);
        Assert.Equal("2026-12-24.2", session.Legal.TermsVersion);
        Assert.False(session.Legal.TransferConsentRequired);
        Assert.False(response.Message.Headers.Contains("Set-Cookie"));
        (await visitor.GetAsync("probe/me")).ExpectProblem(401, "unauthenticated");
    }

    [Fact]
    public async Task A_guest_session_is_created_once_and_kept()
    {
        var visitor = app.Visitor();

        var created = await visitor.PostAsync("auth/guest");
        var guest = created.Read<UserResponse>().User;
        var cookie = Assert.Single(created.Message.Headers.GetValues("Set-Cookie"));

        Assert.Equal("guest", guest.Kind);
        Assert.Equal("en", guest.Locale);
        Assert.StartsWith("mq_session=", cookie);
        Assert.Contains("httponly", cookie);
        Assert.Contains("samesite=lax", cookie);
        Assert.Contains("path=/;", cookie + ";");
        Assert.DoesNotContain("secure", cookie);

        Assert.Equal(guest.Id, (await visitor.PostAsync("auth/guest")).Read<UserResponse>().User.Id);
        Assert.Equal(guest.Id, (await visitor.GetAsync("probe/me")).Read<Guid>());
        Assert.Equal(guest.Id, (await visitor.GetAsync("auth/session")).Read<SessionInfo>().User!.Id);
    }

    [Fact]
    public async Task Outside_development_the_cookie_is_secure()
    {
        await using var live = await TestApp.StartAsync(settings => settings.Environment = "Production");

        var response = await live.Visitor().PostAsync("auth/guest");

        response.Expect(200);
        Assert.Contains("secure", Assert.Single(response.Message.Headers.GetValues("Set-Cookie")));
        Assert.StartsWith("max-age=", Assert.Single(response.Message.Headers.GetValues("Strict-Transport-Security")));
    }

    [Fact]
    public async Task Only_the_hash_of_the_cookie_is_stored()
    {
        var visitor = app.Visitor();
        (await visitor.PostAsync("auth/guest")).Expect(200);
        var token = visitor.Cookies.GetAllCookies()["mq_session"]!.Value;

        Assert.Empty(await app.FindTextAsync(token));
        Assert.True(await app.DbAsync(db => db.UserSessions.AnyAsync(session => session.TokenHash == Tokens.Hash(token))));
    }

    [Fact]
    public async Task Customers_and_staff_cannot_use_each_others_surface()
    {
        var member = await app.MemberAsync();
        var staff = await app.StaffAsync();

        (await member.GetAsync("/api/panel/v1/probe/staff")).ExpectProblem(401, "unauthenticated");
        (await staff.GetAsync("/api/app/v1/probe/me")).ExpectProblem(401, "unauthenticated");

        // Even a valid secret under the other cookie's name opens nothing.
        var secret = member.Cookies.GetAllCookies()["mq_session"]!.Value;
        var forged = await app.Visitor("api/panel/v1").SendAsync(
            HttpMethod.Get, "probe/staff", null, ("Cookie", $"mq_panel={secret}"));
        forged.ExpectProblem(401, "unauthenticated");
    }

    [Fact]
    public async Task Admin_endpoints_are_closed_to_other_staff()
    {
        var admin = await app.StaffAsync(StaffRoles.Admin);
        var staff = await app.StaffAsync(StaffRoles.Staff);

        Assert.Equal(admin.UserId, (await admin.GetAsync("probe/admin")).Read<Guid>());
        Assert.Equal(staff.UserId, (await staff.GetAsync("probe/staff")).Read<Guid>());
        (await staff.GetAsync("probe/admin")).ExpectProblem(403, "forbidden");
    }

    [Fact]
    public async Task Staff_without_the_second_factor_see_nothing()
    {
        var staff = await app.StaffAsync();
        var token = await app.UseAsync(async services =>
        {
            var user = await services.GetRequiredService<PlatformDbContext>().Users.SingleAsync(row => row.Id == staff.UserId);
            var (secret, _) = await services.GetRequiredService<SessionStore>()
                .CreateAsync(user, SessionRealms.Panel, complete: false, CancellationToken.None);
            return secret;
        });
        var pending = app.Visitor("api/panel/v1");

        async Task<ApiResponse> Get(string path) =>
            await pending.SendAsync(HttpMethod.Get, path, null, ("Cookie", $"mq_panel={token}"));

        (await Get("probe/staff")).ExpectProblem(401, "two_factor_required");
        (await Get("probe/admin")).ExpectProblem(401, "two_factor_required");
        var seen = (await Get("probe/pending")).Read<ProbePending>();
        Assert.Null(seen.Id);
        Assert.Equal(staff.UserId, seen.PendingStaffId);

        app.Clock.Advance(TimeSpan.FromMinutes(11));
        Assert.Null((await Get("probe/pending")).Read<ProbePending>().PendingStaffId);
    }

    [Fact]
    public async Task A_changed_security_stamp_ends_the_session_with_the_next_request()
    {
        var member = await app.MemberAsync();
        (await member.GetAsync("probe/me")).Expect(200);

        await app.UseAsync(async services =>
        {
            var users = services.GetRequiredService<UserManager<AppUser>>();
            var user = await users.FindByIdAsync(member.UserId.ToString());
            Assert.True((await users.UpdateSecurityStampAsync(user!)).Succeeded);
        });

        (await member.GetAsync("probe/me")).ExpectProblem(401, "unauthenticated");
    }

    [Fact]
    public async Task A_disabled_staff_account_is_out_at_once()
    {
        var staff = await app.StaffAsync();

        await app.DbAsync(db => db.Users.Where(user => user.Id == staff.UserId)
            .ExecuteUpdateAsync(set => set.SetProperty(user => user.Active, false)));

        (await staff.GetAsync("probe/staff")).ExpectProblem(401, "unauthenticated");
    }

    [Fact]
    public async Task Customer_sessions_slide_and_panel_sessions_do_not()
    {
        var guest = await app.GuestAsync();
        var staff = await app.StaffAsync();

        app.Clock.Advance(TimeSpan.FromHours(11));
        (await staff.GetAsync("probe/staff")).Expect(200);
        app.Clock.Advance(TimeSpan.FromHours(2));
        (await staff.GetAsync("probe/staff")).ExpectProblem(401, "unauthenticated");

        app.Clock.Advance(TimeSpan.FromDays(20));
        var renewed = await guest.GetAsync("probe/me");
        renewed.Expect(200);
        Assert.Contains("max-age=2592000", Assert.Single(renewed.Message.Headers.GetValues("Set-Cookie")));
        app.Clock.Advance(TimeSpan.FromDays(20));
        (await guest.GetAsync("probe/me")).Expect(200);
        app.Clock.Advance(TimeSpan.FromDays(31));
        (await guest.GetAsync("probe/me")).ExpectProblem(401, "unauthenticated");
    }

    [Fact]
    public async Task Members_sign_in_again_after_half_a_year_and_guests_keep_their_bookings()
    {
        var (member, guest) = (await app.MemberAsync(), await app.GuestAsync());
        async Task VisitAsync(int days)
        {
            app.Clock.Advance(TimeSpan.FromDays(days));
            (await guest.GetAsync("probe/me")).Expect(200);
        }

        for (var month = 0; month < 6; month++)
        {
            await VisitAsync(27);
            (await member.GetAsync("probe/me")).Expect(200);
        }

        // 162 days in, the cookie only lasts for what is left of the 180.
        await VisitAsync(10);
        var last = await member.GetAsync("probe/me");
        last.Expect(200);
        var maxAge = Assert.Single(last.Message.Headers.GetValues("Set-Cookie")).Split("; ").Single(part => part.StartsWith("max-age=", StringComparison.Ordinal));
        Assert.InRange(int.Parse(maxAge["max-age=".Length..]), (8 * 86_400) - 600, 8 * 86_400);
        await VisitAsync(7);
        (await member.GetAsync("probe/me")).Expect(200);
        await VisitAsync(1);
        (await member.GetAsync("probe/me")).ExpectProblem(401, "unauthenticated");
    }

    [Fact]
    public async Task AC10_everyone_can_be_signed_out_at_once()
    {
        await using var own = await TestApp.StartAsync(settings => settings.Services = ProbeApp.AddProbes);
        var member = await own.MemberAsync();
        var staff = await own.StaffAsync();

        await own.UseAsync(services => services.GetRequiredService<SessionStore>().RevokeEveryoneAsync(CancellationToken.None));

        (await member.GetAsync("probe/me")).ExpectProblem(401, "unauthenticated");
        (await staff.GetAsync("probe/staff")).ExpectProblem(401, "unauthenticated");
    }
}
