using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Panel;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Maq3ad.Platform.Api.Tests.Panel;

public sealed class SignInTests(TestApp app) : IClassFixture<TestApp>
{
    /// <summary>One address per area that holds data; none may open before the second factor.</summary>
    private static readonly string[] DataPaths = ["staff", "audit", "customers/00000000-0000-0000-0000-000000000001"];

    [Fact]
    public async Task The_first_sign_in_sets_up_two_factor_and_shows_recovery_codes_once()
    {
        var staff = await app.NewStaffAsync();
        var client = app.Visitor(PanelActors.Surface);

        Assert.Equal("twoFactorSetup", (await client.LoginAsync(staff.Email!)).Read<PanelLoginResponse>().Step);
        var setup = (await client.PostAsync("auth/2fa/setup")).Read<TwoFactorSetup>();
        var secret = Base32.Decode(setup.SharedKey);
        var response = await client.VerifyAsync(Totp.CodeAt(secret, app.Now));
        var verified = response.Read<TwoFactorVerified>();

        Assert.StartsWith("otpauth://totp/Maq3ad:", setup.OtpauthUri);
        Assert.StartsWith("<svg", setup.QrSvg);
        Assert.Equal(new PanelUser(staff.Id, staff.Name!, staff.Email!, "admin", MustChangePassword: false), verified.User);
        Assert.Equal(10, verified.RecoveryCodes!.Count);
        var cookie = Assert.Single(response.Message.Headers.GetValues("Set-Cookie"));
        Assert.StartsWith("mq_panel=", cookie);
        Assert.Contains("httponly", cookie);
        Assert.Equal(staff.Id, (await client.GetAsync("auth/session")).Read<PanelSession>().User!.Id);
        (await client.GetAsync("staff")).Expect(200);

        var again = app.Visitor(PanelActors.Surface);
        Assert.Equal("twoFactor", (await again.LoginAsync(staff.Email!)).Read<PanelLoginResponse>().Step);
        Assert.Null((await again.VerifyAsync(app.NextCode(secret))).Read<TwoFactorVerified>().RecoveryCodes);
    }

    [Fact]
    public async Task Secrets_and_recovery_codes_are_not_readable_in_the_database()
    {
        var (_, secret, codes) = await app.EnrolAsync(await app.NewStaffAsync());

        Assert.Empty(await app.FindTextAsync(Base32.Encode(secret)));
        Assert.Empty(await app.FindTextAsync(codes[0]));
        Assert.Empty(await app.FindTextAsync(codes[0].Replace("-", "")));
        var stored = await app.DbAsync(db => db.StaffTwoFactors.Select(row => row.SealedSecret).ToListAsync());
        Assert.All(stored, value => Assert.Equal(-1, value.AsSpan().IndexOf(secret)));
    }

    [Fact]
    public async Task A_password_alone_opens_nothing()
    {
        var staff = await app.NewStaffAsync();
        var (enrolled, _, _) = await app.EnrolAsync(staff);
        (await enrolled.PostAsync("auth/logout")).Expect(204);
        foreach (var account in new[] { staff, await app.NewStaffAsync() })
        {
            var client = app.Visitor(PanelActors.Surface);
            (await client.LoginAsync(account.Email!)).Expect(200);

            foreach (var path in DataPaths)
            {
                (await client.GetAsync(path)).ExpectProblem(401, "two_factor_required");
            }

            (await client.PostAsync("customers/search", new { })).ExpectProblem(401, "two_factor_required");
            (await client.PostAsync("auth/password", new { currentPassword = PanelActors.Password, newPassword = "another-one-9" }))
                .ExpectProblem(401, "two_factor_required");
            Assert.Null((await client.GetAsync("auth/session")).Read<PanelSession>().User);
        }
    }

    [Fact]
    public async Task Someone_with_two_factor_cannot_set_it_up_again_with_the_password()
    {
        var staff = await app.NewStaffAsync();
        await app.EnrolAsync(staff);
        var client = app.Visitor(PanelActors.Surface);
        (await client.LoginAsync(staff.Email!)).Expect(200);

        (await client.PostAsync("auth/2fa/setup")).ExpectProblem(403, "forbidden");
    }

    [Fact]
    public async Task The_steps_need_the_password_first()
    {
        var visitor = app.Visitor(PanelActors.Surface);

        (await visitor.PostAsync("auth/2fa/setup")).ExpectProblem(401, "unauthenticated");
        (await visitor.VerifyAsync("123456")).ExpectProblem(401, "unauthenticated");
    }

    [Fact]
    public async Task Every_wrong_sign_in_gets_the_same_answer()
    {
        var staff = await app.NewStaffAsync();
        var member = await app.MemberAsync();
        var off = await app.NewStaffAsync(StaffRoles.Staff);
        await app.DbAsync(db => db.Users.Where(user => user.Id == off.Id)
            .ExecuteUpdateAsync(set => set.SetProperty(user => user.Active, false)));
        var client = app.Visitor(PanelActors.Surface);

        var answers = new[]
        {
            (await client.LoginAsync(staff.Email!, "wrong-password-1")).ExpectProblem(401, "invalid_credentials"),
            (await client.LoginAsync("nobody@maq3ad.test")).ExpectProblem(401, "invalid_credentials"),
            (await client.LoginAsync(member.Email, TestClient.Password)).ExpectProblem(401, "invalid_credentials"),
            (await client.LoginAsync(off.Email!)).ExpectProblem(401, "invalid_credentials"),
        };

        Assert.Single(answers.Select(answer => answer.Message).Distinct());
        Assert.All(answers, answer => Assert.Null(answer.Params));
        Assert.Empty(client.Cookies.GetAllCookies());
    }

    [Fact]
    public async Task Access_taken_away_while_a_code_is_checked_does_not_end_in_a_session()
    {
        var staff = await app.NewStaffAsync(StaffRoles.Staff);
        var (_, secret, _) = await app.EnrolAsync(staff);
        var client = app.Visitor(PanelActors.Surface);
        (await client.LoginAsync(staff.Email!)).Expect(200);
        var code = app.NextCode(secret);

        // The row is held the way switching the account off holds it, until the check is waiting for it.
        var response = await app.DbAsync(async db =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync();
            await db.Users.Where(user => user.Id == staff.Id).ExecuteUpdateAsync(set => set.SetProperty(user => user.Name, "Held"));
            var checking = client.VerifyAsync(code);
            await Task.Delay(TimeSpan.FromMilliseconds(500));
            Assert.False(checking.IsCompleted);
            await db.UserSessions.Where(session => session.UserId == staff.Id)
                .ExecuteUpdateAsync(set => set.SetProperty(session => session.RevokedAt, app.Now));
            await transaction.CommitAsync();
            return await checking;
        });

        response.ExpectProblem(401, "unauthenticated");
        Assert.False(await app.DbAsync(db => db.UserSessions.AnyAsync(session => session.UserId == staff.Id && session.RevokedAt == null)));
    }

    [Fact]
    public async Task Five_wrong_passwords_pause_the_account_for_a_while()
    {
        var staff = await app.NewStaffAsync();
        var client = app.Visitor(PanelActors.Surface);
        for (var attempt = 0; attempt < 5; attempt++)
        {
            (await client.LoginAsync(staff.Email!, "wrong-password-1")).ExpectProblem(401, "invalid_credentials");
        }

        (await client.LoginAsync(staff.Email!)).ExpectProblem(401, "invalid_credentials");
        app.Clock.Advance(TimeSpan.FromMinutes(16));
        (await client.LoginAsync(staff.Email!)).Expect(200);
    }

    [Fact]
    public async Task Guessing_many_passwords_at_the_same_moment_does_not_get_more_tries()
    {
        var staff = await app.NewStaffAsync();

        await TestApp.RaceAsync(12, index => app.Visitor(PanelActors.Surface).LoginAsync(staff.Email!, $"wrong-password-{index}"));

        (await app.Visitor(PanelActors.Surface).LoginAsync(staff.Email!)).ExpectProblem(401, "invalid_credentials");
    }

    [Fact]
    public async Task A_right_password_clears_earlier_mistakes()
    {
        var staff = await app.NewStaffAsync();
        var client = app.Visitor(PanelActors.Surface);
        for (var round = 0; round < 2; round++)
        {
            for (var attempt = 0; attempt < 4; attempt++)
            {
                (await client.LoginAsync(staff.Email!, "wrong-password-1")).ExpectProblem(401, "invalid_credentials");
            }

            (await client.LoginAsync(staff.Email!)).Expect(200);
        }
    }

    [Fact]
    public async Task A_code_works_once_even_for_two_browsers_at_the_same_moment()
    {
        var staff = await app.NewStaffAsync();
        var (_, secret, _) = await app.EnrolAsync(staff);
        var browsers = new List<TestClient>();
        for (var index = 0; index < 4; index++)
        {
            browsers.Add(app.Visitor(PanelActors.Surface));
            (await browsers[index].LoginAsync(staff.Email!)).Expect(200);
        }

        var code = app.NextCode(secret);
        var answers = await TestApp.RaceAsync(browsers.Count, index => browsers[index].VerifyAsync(code));

        Assert.Single(answers, answer => answer.Status == 200);
        foreach (var refused in answers.Where(answer => answer.Status != 200))
        {
            refused.ExpectProblem(401, "invalid_code");
        }
    }

    [Fact]
    public async Task Wrong_codes_are_refused_and_pause_the_second_step()
    {
        var staff = await app.NewStaffAsync();
        var (_, secret, _) = await app.EnrolAsync(staff);
        var client = app.Visitor(PanelActors.Surface);
        (await client.LoginAsync(staff.Email!)).Expect(200);
        for (var attempt = 0; attempt < 5; attempt++)
        {
            (await client.VerifyAsync(app.WrongCode(secret))).ExpectProblem(401, "invalid_code");
        }

        // Signing in again with the password does not buy new tries.
        var other = app.Visitor(PanelActors.Surface);
        (await other.LoginAsync(staff.Email!)).Expect(200);
        var paused = await other.VerifyAsync(app.NextCode(secret));
        var problem = paused.ExpectProblem(429, "rate_limited");
        Assert.InRange(problem.Params!["retryAfterSeconds"].GetInt32(), 1, 15 * 60);
        Assert.Equal(TimeSpan.FromSeconds(problem.Params["retryAfterSeconds"].GetInt32()), paused.Message.Headers.RetryAfter?.Delta);

        app.Clock.Advance(TimeSpan.FromMinutes(16));
        (await other.LoginAsync(staff.Email!)).Expect(200);
        (await other.VerifyAsync(Totp.CodeAt(secret, app.Now))).Expect(200);
    }

    [Fact]
    public async Task A_recovery_code_replaces_the_phone_exactly_once()
    {
        var staff = await app.NewStaffAsync();
        var (_, _, codes) = await app.EnrolAsync(staff);
        var first = app.Visitor(PanelActors.Surface);
        (await first.LoginAsync(staff.Email!)).Expect(200);

        Assert.Null((await first.VerifyAsync(codes[4].ToLowerInvariant())).Read<TwoFactorVerified>().RecoveryCodes);
        (await first.GetAsync("staff")).Expect(200);

        var second = app.Visitor(PanelActors.Surface);
        (await second.LoginAsync(staff.Email!)).Expect(200);
        (await second.VerifyAsync(codes[4])).ExpectProblem(401, "invalid_code");
        (await second.VerifyAsync(codes[5])).Expect(200);
        Assert.Equal(
            ["staff.enableTwoFactor", "staff.signIn", "staff.signInRecovery", "staff.signInRecovery"],
            (await app.AuditOfAsync(staff.Id)).Select(entry => entry.Action));
    }

    [Fact]
    public async Task Setup_belongs_to_the_sign_in_that_started_it()
    {
        var staff = await app.NewStaffAsync();
        var stranger = app.Visitor(PanelActors.Surface);
        (await stranger.LoginAsync(staff.Email!)).Expect(200);
        var seen = (await stranger.PostAsync("auth/2fa/setup")).Read<TwoFactorSetup>().SharedKey;
        Assert.Equal(seen, (await stranger.PostAsync("auth/2fa/setup")).Read<TwoFactorSetup>().SharedKey);

        var owner = app.Visitor(PanelActors.Surface);
        (await owner.LoginAsync(staff.Email!)).Expect(200);
        (await owner.VerifyAsync(Totp.CodeAt(Base32.Decode(seen), app.Now))).ExpectProblem(401, "invalid_code");
        var own = (await owner.PostAsync("auth/2fa/setup")).Read<TwoFactorSetup>().SharedKey;

        Assert.NotEqual(seen, own);
        (await stranger.VerifyAsync(Totp.CodeAt(Base32.Decode(seen), app.Now))).ExpectProblem(401, "invalid_code");
        (await owner.VerifyAsync(Totp.CodeAt(Base32.Decode(own), app.Now))).Expect(200);
        (await stranger.PostAsync("auth/2fa/setup")).ExpectProblem(403, "forbidden");
    }

    [Fact]
    public async Task Two_requests_for_the_setup_get_the_same_secret()
    {
        var client = app.Visitor(PanelActors.Surface);
        (await client.LoginAsync((await app.NewStaffAsync()).Email!)).Expect(200);

        var answers = await TestApp.RaceAsync(4, _ => client.PostAsync("auth/2fa/setup"));

        Assert.Single(answers.Select(answer => answer.Read<TwoFactorSetup>().SharedKey).Distinct());
    }

    [Fact]
    public async Task The_time_between_the_steps_is_short()
    {
        var staff = await app.NewStaffAsync();
        var (_, secret, _) = await app.EnrolAsync(staff);
        var client = app.Visitor(PanelActors.Surface);
        (await client.LoginAsync(staff.Email!)).Expect(200);

        app.Clock.Advance(TimeSpan.FromMinutes(11));

        (await client.VerifyAsync(Totp.CodeAt(secret, app.Now))).ExpectProblem(401, "unauthenticated");
    }

    [Fact]
    public async Task Signing_out_ends_the_session_on_the_server()
    {
        var staff = await app.StaffAsync();
        var cookie = Cookie(staff);

        (await staff.PostAsync("auth/logout")).Expect(204);

        Assert.Null((await staff.GetAsync("auth/session")).Read<PanelSession>().User);
        (await app.Visitor(PanelActors.Surface).SendAsync(HttpMethod.Get, "staff", null, ("Cookie", cookie)))
            .ExpectProblem(401, "unauthenticated");
    }

    [Fact]
    public async Task A_new_password_ends_the_other_sessions_only()
    {
        var staff = await app.NewStaffAsync();
        var (here, secret, _) = await app.EnrolAsync(staff);
        var elsewhere = app.Visitor(PanelActors.Surface);
        (await elsewhere.LoginAsync(staff.Email!)).Expect(200);
        (await elsewhere.VerifyAsync(app.NextCode(secret))).Expect(200);
        var before = Cookie(here);

        (await here.PostAsync("auth/password", new { currentPassword = "wrong-password-1", newPassword = "brand-new-pass-1" }))
            .ExpectProblem(401, "invalid_credentials");
        (await here.PostAsync("auth/password", new { currentPassword = PanelActors.Password, newPassword = "short1" }))
            .ExpectInvalid("newPassword", "weak_password");
        Assert.Equal(before, Cookie(here));
        (await here.PostAsync("auth/password", new { currentPassword = PanelActors.Password, newPassword = "brand-new-pass-1" })).Expect(204);

        (await here.GetAsync("staff")).Expect(200);
        Assert.NotEqual(before, Cookie(here));
        (await app.Visitor(PanelActors.Surface).SendAsync(HttpMethod.Get, "staff", null, ("Cookie", before)))
            .ExpectProblem(401, "unauthenticated");
        (await elsewhere.GetAsync("staff")).ExpectProblem(401, "unauthenticated");
        (await elsewhere.LoginAsync(staff.Email!)).ExpectProblem(401, "invalid_credentials");
        (await elsewhere.LoginAsync(staff.Email!, "brand-new-pass-1")).Expect(200);
    }

    [Fact]
    public async Task Sign_ins_are_audited_and_dated()
    {
        var staff = await app.NewStaffAsync();
        await app.EnrolAsync(staff);

        Assert.Equal(["staff.enableTwoFactor", "staff.signIn"], (await app.AuditOfAsync(staff.Id)).Select(entry => entry.Action));
        Assert.NotNull(await app.DbAsync(db => db.Users.Where(user => user.Id == staff.Id).Select(user => user.LastLoginAt).SingleAsync()));
    }

    [Fact]
    public async Task Refused_sign_ins_leave_one_line_each_with_the_account_and_never_with_the_address()
    {
        var log = new LogCollector();
        await using var own = await TestApp.StartAsync(settings => settings.Services = services => services.AddSingleton<ILoggerProvider>(log));
        var staff = await own.NewStaffAsync();
        var (enrolled, secret, _) = await own.EnrolAsync(staff);
        var client = own.Visitor(PanelActors.Surface);

        (await client.LoginAsync("someone.private@maq3ad.test", "typed-secret-1")).ExpectProblem(401, "invalid_credentials");
        (await client.LoginAsync(staff.Email!, "typed-secret-1")).ExpectProblem(401, "invalid_credentials");
        Assert.Single(Lines("PasswordRefused at sign-in: no such account, staff"));
        Assert.Single(Lines($"PasswordRefused at sign-in: wrong password, staff {staff.Id}"));
        Assert.Equal(2, Lines("efused").Count);

        (await enrolled.PostAsync("auth/password", new { currentPassword = "typed-secret-1", newPassword = "brand-new-pass-1" }))
            .ExpectProblem(401, "invalid_credentials");
        Assert.Single(Lines($"PasswordRefused at confirmation: wrong password, staff {staff.Id}"));
        Assert.Equal(3, Lines("efused").Count);

        for (var attempt = 0; attempt < 3; attempt++)
        {
            (await client.LoginAsync(staff.Email!, "typed-secret-1")).ExpectProblem(401, "invalid_credentials");
        }

        Assert.Single(Lines($"AccountPaused for 15 minutes after 5 wrong passwords: staff {staff.Id}"));
        Assert.Equal(6, Lines("efused").Count);
        own.Clock.Advance(TimeSpan.FromMinutes(16));

        (await client.LoginAsync(staff.Email!)).Expect(200);
        for (var attempt = 0; attempt < 5; attempt++)
        {
            (await client.VerifyAsync(own.WrongCode(secret))).ExpectProblem(401, "invalid_code");
        }

        (await client.VerifyAsync(own.NextCode(secret))).ExpectProblem(429, "rate_limited");
        Assert.Equal(5, Lines($"{staff.Id}: wrong second factor").Count);
        Assert.Single(Lines($"codes of {staff.Id} are paused until"));
        Assert.Single(Lines($"{staff.Id}: codes are paused until"));

        await own.UseAsync(services => services.GetRequiredService<TemporaryPasswords>().MarkAsync(staff.Id, CancellationToken.None));
        own.Clock.Advance(TimeSpan.FromHours(73));
        (await client.LoginAsync(staff.Email!)).ExpectProblem(401, "invalid_credentials");
        Assert.Single(Lines($"{staff.Id}: the temporary password has expired"));
        Assert.Equal(13, Lines("efused").Count);

        await own.DbAsync(db => db.Users.Where(user => user.Id == staff.Id)
            .ExecuteUpdateAsync(set => set.SetProperty(user => user.Active, false)));
        (await client.LoginAsync(staff.Email!)).ExpectProblem(401, "invalid_credentials");
        Assert.Equal(2, Lines("PasswordRefused at sign-in: no such account, staff").Count);
        Assert.Equal(14, Lines("efused").Count);

        Assert.DoesNotContain(log.Lines, line => line.Contains('@') || line.Contains("typed-secret-1") || line.Contains(PanelActors.Password));

        List<string> Lines(string part) => [.. log.Lines.Where(line => line.Contains(part))];
    }

    [Fact]
    public async Task Missing_fields_are_named()
    {
        var client = app.Visitor(PanelActors.Surface);

        (await client.PostAsync("auth/login", new { email = "", password = "" })).ExpectInvalid("email", "required");
    }

    private static string Cookie(TestClient staff) => $"mq_panel={staff.Cookies.GetAllCookies()["mq_panel"]!.Value}";
}
