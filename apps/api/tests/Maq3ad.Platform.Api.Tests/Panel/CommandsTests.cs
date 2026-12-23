using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Panel;
using Maq3ad.Platform.Api.Schedule;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Panel;

public sealed class CommandsTests(TestApp app) : IClassFixture<TestApp>
{
    [Fact]
    public async Task AC10_revoking_everything_signs_everyone_out_and_stops_calendar_links()
    {
        await using var own = await TestApp.StartAsync(_ => { });
        var guest = await own.GuestAsync();
        var member = await own.MemberAsync();
        var admin = await own.StaffAsync();
        var link = await own.UseAsync(services => services.GetRequiredService<CalendarFeeds>().RotateAsync(member.UserId, default));

        Assert.Equal(2, await RunAsync(own, "access", "revoke-all"));
        (await admin.GetAsync("staff")).Expect(200);
        Assert.Equal(0, await RunAsync(own, "access", "revoke-all", "confirm"));

        (await admin.GetAsync("staff")).ExpectProblem(401, "unauthenticated");
        Assert.Null((await guest.GetAsync("auth/session")).Read<SessionInfo>().User);
        Assert.Null((await member.GetAsync("auth/session")).Read<SessionInfo>().User);
        Assert.Null(await own.UseAsync(services => services.GetRequiredService<CalendarFeeds>().OwnerAsync(link, default)));
        Assert.Equal(
            new[] { ("access.calendarLinksRevoked", 1), ("access.sessionsRevoked", 3) },
            (await own.DbAsync(db => db.MaintenanceRuns.OrderBy(run => run.Kind).ToListAsync())).Select(run => (run.Kind, run.Count)));
    }

    [Fact]
    public async Task The_first_admin_comes_from_the_command_line()
    {
        var email = $"first-{Guid.NewGuid():N}@maq3ad.test";

        Assert.Equal(2, await RunAsync(app, "staff", "create-admin", email));
        Assert.Equal(1, await RunAsync(app, "staff", "create-admin", "not-an-address", "Someone"));
        Assert.Equal(0, await RunAsync(app, "staff", "create-admin", email, "First", "Admin"));
        Assert.Equal(1, await RunAsync(app, "staff", "create-admin", email, "Second", "Admin"));

        var created = await app.DbAsync(db => db.Users.AsNoTracking().SingleAsync(user => user.Email == email));
        Assert.Equal(("First Admin", UserKinds.Staff, StaffRoles.Admin), (created.Name, created.Kind, created.StaffRole));
        Assert.False(created.TwoFactorEnabled);
        Assert.True(await app.DbAsync(db => db.StaffTemporaryPasswords.AnyAsync(row => row.UserId == created.Id)));
    }

    [Fact]
    public async Task A_reset_replaces_the_password_and_the_second_factor_and_ends_every_session()
    {
        var staff = await app.NewStaffAsync();
        var (signedIn, _, _) = await app.EnrolAsync(staff);

        Assert.Equal(0, await RunAsync(app, "staff", "reset", staff.Email!.ToUpperInvariant()));

        (await signedIn.GetAsync("staff")).ExpectProblem(401, "unauthenticated");
        (await app.Visitor(PanelActors.Surface).LoginAsync(staff.Email!)).ExpectProblem(401, "invalid_credentials");
        Assert.False(await app.DbAsync(db => db.StaffTwoFactors.AnyAsync(factor => factor.UserId == staff.Id)));
        Assert.False(await app.DbAsync(db => db.StaffRecoveryCodes.AnyAsync(code => code.UserId == staff.Id)));

        var first = await app.DbAsync(db => db.StaffTemporaryPasswords.AsNoTracking().SingleAsync(row => row.UserId == staff.Id));
        Assert.InRange(first.ExpiresAt, app.Now.AddHours(71.9), app.Now.AddHours(72));
        app.Clock.Advance(TimeSpan.FromHours(80));
        Assert.Equal(0, await RunAsync(app, "staff", "reset", staff.Email!));
        var second = await app.DbAsync(db => db.StaffTemporaryPasswords.AsNoTracking().SingleAsync(row => row.UserId == staff.Id));
        Assert.True(second.ExpiresAt > app.Now);
    }

    [Fact]
    public async Task A_reset_never_touches_a_customer()
    {
        var member = await app.MemberAsync();

        Assert.Equal(1, await RunAsync(app, "staff", "reset", member.Email));

        (await member.GetAsync("auth/session")).Expect(200);
        Assert.NotNull((await member.GetAsync("auth/session")).Read<SessionInfo>().User);
    }

    [Fact]
    public async Task Retention_runs_from_the_command_line()
    {
        Assert.Equal(2, await RunAsync(app, "retention"));
        Assert.Equal(0, await RunAsync(app, "retention", "run"));
        Assert.Equal(1, await app.DbAsync(db => db.MaintenanceRuns.CountAsync(run => run.Kind == MaintenanceKinds.Accounts)));
    }

    private static Task<int> RunAsync(TestApp target, string name, params string[] arguments) => target.UseAsync(services =>
        services.GetServices<IConsoleCommand>().Single(command => command.Name == name).RunAsync(arguments, CancellationToken.None));
}
