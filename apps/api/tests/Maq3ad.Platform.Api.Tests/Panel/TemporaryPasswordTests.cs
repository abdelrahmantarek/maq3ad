using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Http;
using Maq3ad.Platform.Api.Panel;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Panel;

/// <summary>A password that somebody else handed over: it runs out, and opens nothing until it is replaced.</summary>
public sealed class TemporaryPasswordTests(TestApp app) : IClassFixture<TestApp>
{
    private const string Own = "my-own-passphrase-3";

    [Fact]
    public async Task It_opens_nothing_until_its_owner_has_replaced_it()
    {
        var (staff, temporary) = await CreateAsync(StaffRoles.Admin);
        var client = await SignInAsync(staff.Email!, temporary);

        Assert.True((await client.GetAsync("auth/session")).Read<PanelSession>().User!.MustChangePassword);
        foreach (var path in new[] { "staff", "audit", "matches", "pitches", "calendar?from=2026-12-01&days=1", $"customers/{Guid.NewGuid()}" })
        {
            (await client.GetAsync(path)).ExpectProblem(403, "password_change_required");
        }

        (await client.PostAsync("customers/search", new { })).ExpectProblem(403, "password_change_required");
        (await client.PostAsync("ticket-orders/search", new { })).ExpectProblem(403, "password_change_required");
        (await client.PostAsync("staff", new { })).ExpectProblem(403, "password_change_required");

        (await client.PostAsync("auth/password", new { currentPassword = temporary, newPassword = Own })).Expect(204);

        Assert.False((await client.GetAsync("auth/session")).Read<PanelSession>().User!.MustChangePassword);
        (await client.GetAsync("staff")).Expect(200);
        (await client.PostAsync("customers/search", new { })).Expect(200);
    }

    [Fact]
    public async Task The_second_factor_says_that_a_new_password_is_due()
    {
        var (staff, temporary) = await CreateAsync();
        var client = app.Visitor(PanelActors.Surface);
        (await client.LoginAsync(staff.Email!, temporary)).Expect(200);
        var secret = Base32.Decode((await client.PostAsync("auth/2fa/setup")).Read<TwoFactorSetup>().SharedKey);

        var verified = (await client.VerifyAsync(Totp.CodeAt(secret, app.Now))).Read<TwoFactorVerified>();

        Assert.True(verified.User.MustChangePassword);
        (await client.GetAsync("pitches")).ExpectProblem(403, "password_change_required");
        (await client.PostAsync("auth/logout")).Expect(204);
    }

    [Fact]
    public async Task Typing_it_again_does_not_make_it_permanent()
    {
        var (staff, temporary) = await CreateAsync();
        var client = await SignInAsync(staff.Email!, temporary);

        (await client.PostAsync("auth/password", new { currentPassword = temporary, newPassword = temporary }))
            .ExpectInvalid("newPassword", "same_password");
        (await client.PostAsync("auth/password", new { currentPassword = "wrong-password-1", newPassword = Own }))
            .ExpectProblem(401, "invalid_credentials");

        (await client.GetAsync("pitches")).ExpectProblem(403, "password_change_required");
    }

    [Fact]
    public async Task It_runs_out_after_three_days_with_the_answer_of_a_wrong_password()
    {
        var (used, usedPassword) = await CreateAsync();
        var (late, latePassword) = await CreateAsync();
        (await (await SignInAsync(used.Email!, usedPassword)).PostAsync("auth/password", new { currentPassword = usedPassword, newPassword = Own }))
            .Expect(204);
        app.Clock.Advance(TimeSpan.FromHours(71));
        (await app.Visitor(PanelActors.Surface).LoginAsync(late.Email!, latePassword)).Expect(200);

        app.Clock.Advance(TimeSpan.FromHours(1));

        var client = app.Visitor(PanelActors.Surface);
        var expired = (await client.LoginAsync(late.Email!, latePassword)).ExpectProblem(401, "invalid_credentials");
        var wrong = (await client.LoginAsync(late.Email!, "wrong-password-1")).ExpectProblem(401, "invalid_credentials");
        Assert.Equal((wrong.Message, wrong.Params is null, wrong.Errors is null), (expired.Message, expired.Params is null, expired.Errors is null));
        Assert.Empty(client.Cookies.GetAllCookies());
        (await app.Visitor(PanelActors.Surface).LoginAsync(used.Email!, Own)).Expect(200);
    }

    [Fact]
    public async Task How_long_it_works_can_be_set()
    {
        await using var strict = await TestApp.StartAsync(settings => settings.Values["Panel:TemporaryPasswordHours"] = "2");
        var (staff, temporary) = await CreateAsync(strict);

        strict.Clock.Advance(TimeSpan.FromMinutes(119));
        (await strict.Visitor(PanelActors.Surface).LoginAsync(staff.Email!, temporary)).Expect(200);
        strict.Clock.Advance(TimeSpan.FromMinutes(1));
        (await strict.Visitor(PanelActors.Surface).LoginAsync(staff.Email!, temporary)).ExpectProblem(401, "invalid_credentials");
    }

    [Theory]
    [InlineData("0")]
    [InlineData("169")]
    public async Task A_period_that_makes_no_sense_stops_the_start(string hours)
    {
        var failure = await Assert.ThrowsAnyAsync<Exception>(async () =>
        {
            await using var broken = await TestApp.StartAsync(settings => settings.Values["Panel:TemporaryPasswordHours"] = hours);
            await broken.Visitor().GetAsync("/api/health");
        });

        Assert.Contains("Panel:TemporaryPasswordHours", failure.ToString());
    }

    [Fact]
    public async Task Accounts_with_a_password_of_their_own_are_not_asked()
    {
        var own = await app.NewStaffAsync();
        var (client, _, _) = await app.EnrolAsync(own);
        app.Clock.Advance(TimeSpan.FromHours(1));

        Assert.False((await client.GetAsync("auth/session")).Read<PanelSession>().User!.MustChangePassword);
        (await client.GetAsync("staff")).Expect(200);
        Assert.False(await app.DbAsync(db => db.StaffTemporaryPasswords.AnyAsync(row => row.UserId == own.Id)));
    }

    /// <summary>A reset during an incident has to win over whoever is changing the password at that moment.</summary>
    [Fact]
    public async Task A_password_change_that_waited_for_a_reset_is_refused()
    {
        var staff = await app.NewStaffAsync();
        var (client, _, _) = await app.EnrolAsync(staff);

        var response = await app.DbAsync(async db =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync();
            await db.Users.Where(user => user.Id == staff.Id).ExecuteUpdateAsync(set => set.SetProperty(user => user.Name, "Held"));
            var changing = client.PostAsync("auth/password", new { currentPassword = PanelActors.Password, newPassword = Own });
            await Task.Delay(TimeSpan.FromMilliseconds(500));
            Assert.False(changing.IsCompleted);
            await db.UserSessions.Where(session => session.UserId == staff.Id)
                .ExecuteUpdateAsync(set => set.SetProperty(session => session.RevokedAt, app.Now));
            await transaction.CommitAsync();
            return await changing;
        });

        response.ExpectProblem(401, "unauthenticated");
        (await app.Visitor(PanelActors.Surface).LoginAsync(staff.Email!, Own)).ExpectProblem(401, "invalid_credentials");
    }

    /// <summary>The gate is for every controller of the panel, whoever adds it, and for nobody else's.</summary>
    [Fact]
    public void The_gate_stands_in_front_of_every_panel_controller_but_the_front_door()
    {
        var controllers = app.Services.GetRequiredService<IActionDescriptorCollectionProvider>().ActionDescriptors.Items
            .OfType<ControllerActionDescriptor>()
            .GroupBy(action => action.ControllerTypeInfo.AsType())
            .ToDictionary(group => group.Key, group => group.All(action => action.FilterDescriptors.Any(filter =>
                filter.Filter is Microsoft.AspNetCore.Mvc.TypeFilterAttribute { ImplementationType: var type } && type == typeof(PasswordChangeGate))));

        Assert.False(controllers[typeof(PanelAuthController)]);
        Assert.True(controllers.Count(pair => pair.Value) >= 5);
        Assert.All(controllers.Where(pair => pair.Key != typeof(PanelAuthController)), pair =>
            Assert.Equal(pair.Key.IsAssignableTo(typeof(PanelApiController)), pair.Value));
    }

    private Task<(AppUser Staff, string Password)> CreateAsync(string role = StaffRoles.Staff) => CreateAsync(app, role);

    private static Task<(AppUser Staff, string Password)> CreateAsync(TestApp target, string role = StaffRoles.Staff) =>
        target.UseAsync(async services => (await services.GetRequiredService<StaffService>().AddWithTemporaryPasswordAsync(
            "Handed Over", $"handed-{Guid.NewGuid():N}@maq3ad.test", role, CancellationToken.None)).Value);

    private async Task<TestClient> SignInAsync(string email, string password)
    {
        var client = app.Visitor(PanelActors.Surface);
        (await client.LoginAsync(email, password)).Expect(200);
        var secret = Base32.Decode((await client.PostAsync("auth/2fa/setup")).Read<TwoFactorSetup>().SharedKey);
        (await client.VerifyAsync(Totp.CodeAt(secret, app.Now))).Expect(200);
        return client;
    }
}
