using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Panel;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Tests.Panel;

public sealed class StaffTests(TestApp app) : IClassFixture<TestApp>
{
    [Fact]
    public async Task Only_admins_reach_staff_customers_and_the_audit_log()
    {
        var staff = await app.StaffAsync(StaffRoles.Staff);
        var guest = await app.GuestAsync();
        var member = await app.MemberAsync();
        (string Method, string Path)[] closed =
        [
            ("GET", "staff"), ("POST", "staff"), ("PATCH", $"staff/{staff.UserId}"), ("GET", "audit"),
            ("POST", "customers/search"), ("GET", $"customers/{member.UserId}"), ("POST", $"customers/{member.UserId}/reveal"),
            ("POST", $"customers/{member.UserId}/export"), ("POST", $"customers/{member.UserId}/erase"),
        ];
        foreach (var (method, path) in closed)
        {
            var absolute = $"/{PanelActors.Surface}/{path}";
            (await staff.SendAsync(new HttpMethod(method), path, new { })).ExpectProblem(403, "forbidden");
            (await guest.SendAsync(new HttpMethod(method), absolute, new { })).ExpectProblem(401, "unauthenticated");
            (await member.SendAsync(new HttpMethod(method), absolute, new { })).ExpectProblem(401, "unauthenticated");
        }

        Assert.Empty(await app.AuditOfAsync(member.UserId));
    }

    [Fact]
    public async Task A_new_account_signs_in_with_its_temporary_password_and_sets_up_two_factor()
    {
        var admin = await app.StaffAsync();
        var email = $"Desk-{Guid.NewGuid():N}@Maq3ad.test";

        var created = (await admin.PostAsync("staff", new { name = " Desk Two ", email, role = "staff" })).Read<StaffCreated>(201);

        Assert.Equal("Desk Two", created.Staff.Name);
        Assert.Equal(email.ToLowerInvariant(), created.Staff.Email);
        Assert.False(created.Staff.TwoFactorEnabled);
        Assert.Null(created.Staff.LastLoginAt);
        Assert.Equal("staff.create", Assert.Single(await app.AuditOfAsync(created.Staff.Id)).Action);
        Assert.Empty(await app.FindTextAsync(created.TemporaryPassword));
        var step = (await app.Visitor(PanelActors.Surface).LoginAsync(email, created.TemporaryPassword)).Read<PanelLoginResponse>().Step;
        Assert.Equal("twoFactorSetup", step);
        Assert.Equal(
            created.Staff.Id, await app.DbAsync(db => db.StaffTemporaryPasswords.Where(row => row.UserId == created.Staff.Id).Select(row => row.UserId).SingleAsync()));
        (await admin.PostAsync("staff", new { name = "Again", email, role = "staff" })).ExpectProblem(409, "email_taken");
    }

    [Fact]
    public async Task Bad_input_is_refused_by_field()
    {
        var admin = await app.StaffAsync();

        (await admin.PostAsync("staff", new { name = "X", email = "not-an-address", role = "staff" })).ExpectInvalid("email", "invalid_email");
        (await admin.PostAsync("staff", new { name = "X", email = "x@maq3ad.test", role = "owner" })).ExpectInvalid("role");
        (await admin.PatchAsync($"staff/{admin.UserId}", new { role = "owner" })).ExpectInvalid("role");
        (await admin.PatchAsync($"staff/{Guid.NewGuid()}", new { active = false })).ExpectProblem(404, "not_found");
        (await admin.PatchAsync($"staff/{(await app.MemberAsync()).UserId}", new { active = false })).ExpectProblem(404, "not_found");
    }

    [Fact]
    public async Task Switching_an_account_off_ends_its_session_with_the_next_request()
    {
        var admin = await app.StaffAsync();
        var staff = await app.StaffAsync();
        (await staff.GetAsync("staff")).Expect(200);

        Assert.False((await admin.PatchAsync($"staff/{staff.UserId}", new { active = false })).Read<PanelStaff>().Active);

        (await staff.GetAsync("staff")).ExpectProblem(401, "unauthenticated");
        (await app.Visitor(PanelActors.Surface).LoginAsync(staff.Email, TestClient.Password)).ExpectProblem(401, "invalid_credentials");
        Assert.True((await admin.PatchAsync($"staff/{staff.UserId}", new { active = true })).Read<PanelStaff>().Active);
        (await staff.GetAsync("staff")).ExpectProblem(401, "unauthenticated");
        Assert.Equal(["staff.deactivate", "staff.activate"], (await app.AuditOfAsync(staff.UserId)).Select(entry => entry.Action));
    }

    [Fact]
    public async Task A_role_change_applies_to_the_next_request()
    {
        var admin = await app.StaffAsync();
        var other = await app.StaffAsync();

        (await admin.PatchAsync($"staff/{other.UserId}", new { role = "staff" })).Expect(200);

        (await other.GetAsync("staff")).ExpectProblem(403, "forbidden");
        Assert.Equal("admin to staff", Assert.Single(await app.AuditOfAsync(other.UserId)).Summary);
    }

    [Fact]
    public async Task Resetting_two_factor_forgets_the_phone_and_the_recovery_codes()
    {
        var admin = await app.StaffAsync();
        var staff = await app.NewStaffAsync(StaffRoles.Staff);
        var (client, secret, codes) = await app.EnrolAsync(staff);

        Assert.False((await admin.PatchAsync($"staff/{staff.Id}", new { resetTwoFactor = true })).Read<PanelStaff>().TwoFactorEnabled);

        Assert.Null((await client.GetAsync("auth/session")).Read<PanelSession>().User);
        Assert.Equal("twoFactorSetup", (await client.LoginAsync(staff.Email!)).Read<PanelLoginResponse>().Step);
        (await client.VerifyAsync(app.NextCode(secret))).ExpectProblem(401, "invalid_code");
        (await client.VerifyAsync(codes[0])).ExpectProblem(401, "invalid_code");
    }

    [Fact]
    public async Task The_last_admin_stays()
    {
        await using var alone = await TestApp.StartAsync(_ => { });
        var admin = await alone.StaffAsync();
        await alone.StaffAsync(StaffRoles.Staff);

        (await admin.PatchAsync($"staff/{admin.UserId}", new { active = false })).ExpectProblem(409, "last_admin");
        (await admin.PatchAsync($"staff/{admin.UserId}", new { role = "staff" })).ExpectProblem(409, "last_admin");
        (await admin.GetAsync("staff")).Expect(200);
        Assert.Empty(await alone.AuditOfAsync(admin.UserId));
    }

    [Fact]
    public async Task Two_admins_who_switch_each_other_off_cannot_both_succeed()
    {
        await using var alone = await TestApp.StartAsync(_ => { });
        TestClient[] admins = [await alone.StaffAsync(), await alone.StaffAsync()];

        var answers = await TestApp.RaceAsync(2, index =>
            admins[index].PatchAsync($"staff/{admins[1 - index].UserId}", new { active = false }));

        Assert.Single(answers, answer => answer.Status == 200);
        Assert.Equal(1, await alone.DbAsync(db => db.Users.CountAsync(user => user.Kind == "staff" && user.Active)));
    }

    [Fact]
    public async Task Demo_mode_accepts_reserved_addresses_only()
    {
        await using var demo = await TestApp.StartAsync(settings => settings.Values["Demo:Enabled"] = "true");
        var admin = await demo.StaffAsync();

        (await admin.PostAsync("staff", new { name = "Real", email = "someone@gmail.com", role = "staff" })).ExpectProblem(422, "demo_email_only");
        (await admin.PostAsync("staff", new { name = "Sample", email = "someone@example.com", role = "staff" })).Expect(201);
        Assert.True((await admin.GetAsync("auth/session")).Read<PanelSession>().Demo);
    }
}
