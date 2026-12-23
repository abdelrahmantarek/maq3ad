using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Panel;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Panel;

/// <summary>The sample accounts and the code endpoint other suites sign in to the panel with.</summary>
public sealed class SeedTests
{
    private const string Chosen = "a-chosen-passphrase-1";

    [Theory]
    [InlineData(PanelSeeder.AdminEmail, StaffRoles.Admin)]
    [InlineData(PanelSeeder.StaffEmail, StaffRoles.Staff)]
    public async Task AD7_a_sample_account_signs_in_with_the_code_of_the_development_endpoint(string email, string role)
    {
        await using var app = await SeededAsync();
        var client = app.Visitor(PanelActors.Surface);

        Assert.Equal(LoginSteps.TwoFactor, (await client.LoginAsync(email, Chosen)).Read<PanelLoginResponse>().Step);
        (await client.VerifyAsync(await CodeAsync(app, email))).Expect(200);
        var session = (await client.GetAsync("auth/session")).Read<PanelSession>();

        Assert.Equal(role, session.User!.Role);
        Assert.False(session.User.MustChangePassword);
        (await client.GetAsync("pitches")).Expect(200);

        app.Clock.Advance(TimeSpan.FromDays(30));
        (await app.Visitor(PanelActors.Surface).LoginAsync(email, Chosen)).Expect(200);
    }

    [Fact]
    public async Task The_endpoint_says_when_the_next_code_works()
    {
        await using var app = await SeededAsync();
        for (var round = 0; round < 3; round++)
        {
            var client = app.Visitor(PanelActors.Surface);
            (await client.LoginAsync(PanelSeeder.AdminEmail, Chosen)).Expect(200);
            var next = (await app.Visitor("api/dev").GetAsync($"totp?email={PanelSeeder.AdminEmail}")).Read<DevTotpCode>();
            if (next.UsableAt > app.Now)
            {
                app.Clock.SetUtcNow(next.UsableAt);
            }

            (await client.VerifyAsync(next.Code)).Expect(200);
        }
    }

    [Fact]
    public async Task Codes_are_given_for_set_up_staff_only()
    {
        await using var app = await SeededAsync();
        var member = await app.MemberAsync();
        var fresh = await app.NewStaffAsync();
        var dev = app.Visitor("api/dev");

        (await dev.GetAsync($"totp?email={member.Email}")).ExpectProblem(404, "not_found");
        (await dev.GetAsync($"totp?email={fresh.Email}")).ExpectProblem(404, "not_found");
        (await dev.GetAsync("totp")).Expect(400);
    }

    [Fact]
    public async Task Outside_development_there_are_no_codes_and_no_sample_accounts()
    {
        await using var live = await TestApp.StartAsync(settings => settings.Environment = "Production");

        Assert.Equal(404, (await live.Visitor("api/dev").GetAsync($"totp?email={PanelSeeder.AdminEmail}")).Status);
        (await live.Visitor(PanelActors.Surface).LoginAsync(PanelSeeder.AdminEmail, Chosen)).ExpectProblem(401, "invalid_credentials");
    }

    [Theory]
    [InlineData("")]
    [InlineData("short")]
    public async Task A_deployment_without_the_key_does_not_start(string key)
    {
        var failure = await Assert.ThrowsAnyAsync<Exception>(async () =>
        {
            await using var live = await TestApp.StartAsync(settings =>
            {
                settings.Environment = "Production";
                settings.Values["Panel:TwoFactorKey"] = key;
            });
            await live.Visitor().GetAsync("/api/health");
        });

        Assert.Contains("Panel:TwoFactorKey", failure.ToString());
    }

    private static async Task<TestApp> SeededAsync()
    {
        var app = await TestApp.StartAsync(settings => settings.Values[PanelSeeder.PasswordSetting] = Chosen);
        await app.UseAsync(services => services.GetRequiredService<DatabaseInitializer>().SeedAsync(CancellationToken.None));
        return app;
    }

    private static async Task<string> CodeAsync(TestApp app, string email) =>
        (await app.Visitor("api/dev").GetAsync($"totp?email={email}")).Read<DevTotpCode>().Code;
}
