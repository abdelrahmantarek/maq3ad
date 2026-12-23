using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Panel;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Panel;

/// <summary>Staff who go through the real front door, unlike the harness's ready-made sessions.</summary>
internal static class PanelActors
{
    public const string Surface = "api/panel/v1";
    public const string Password = "a-long-passphrase-7";

    /// <summary>A staff account that never signed in.</summary>
    public static Task<AppUser> NewStaffAsync(this TestApp app, string role = StaffRoles.Admin) => app.UseAsync(async services =>
        (await services.GetRequiredService<StaffService>().AddAsync(
            $"New {role}", $"new-{Guid.NewGuid():N}@maq3ad.test", role, Password, CancellationToken.None)).Value);

    public static Task<ApiResponse> LoginAsync(this TestClient client, string email, string password = Password) =>
        client.PostAsync("auth/login", new { email, password });

    /// <summary>Password, set-up and first code: a browser that is signed in, its secret and recovery codes.</summary>
    public static async Task<(TestClient Client, byte[] Secret, IReadOnlyList<string> RecoveryCodes)> EnrolAsync(this TestApp app, AppUser staff)
    {
        var client = app.Visitor(Surface);
        Assert.Equal(LoginSteps.TwoFactorSetup, (await client.LoginAsync(staff.Email!)).Read<PanelLoginResponse>().Step);
        var secret = Base32.Decode((await client.PostAsync("auth/2fa/setup")).Read<TwoFactorSetup>().SharedKey);
        var verified = (await client.VerifyAsync(Totp.CodeAt(secret, app.Now))).Read<TwoFactorVerified>();
        return (client, secret, verified.RecoveryCodes!);
    }

    public static Task<ApiResponse> VerifyAsync(this TestClient client, string code) =>
        client.PostAsync("auth/2fa/verify", new { code });

    /// <summary>Moves past the accepted code, so that the next one is new.</summary>
    public static string NextCode(this TestApp app, byte[] secret)
    {
        app.Clock.Advance(TimeSpan.FromSeconds(Totp.StepSeconds));
        return Totp.CodeAt(secret, app.Now);
    }

    /// <summary>A code no step near now produces.</summary>
    public static string WrongCode(this TestApp app, byte[] secret)
    {
        var near = Enumerable.Range(-3, 7).Select(offset => Totp.CodeForStep(secret, Totp.StepAt(app.Now) + offset)).ToHashSet();
        return Enumerable.Range(0, 100).Select(number => number.ToString("D6")).First(code => !near.Contains(code));
    }

    public static Task<List<Maq3ad.Platform.Api.Audit.AuditEntry>> AuditOfAsync(this TestApp app, Guid subjectId) => app.DbAsync(db =>
        Task.FromResult(db.AuditEntries.Where(entry => entry.SubjectId == subjectId.ToString()).OrderBy(entry => entry.Id).ToList()));
}
