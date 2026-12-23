using Maq3ad.Platform.Api.Audit;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Panel;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Tests.Panel;

/// <summary>Every test starts its own application: the job looks at all accounts at once.</summary>
public sealed class RetentionJobTests
{
    [Fact]
    public async Task AC5_only_what_is_past_its_period_is_erased()
    {
        await using var app = await StartAsync(demo: true);
        var bookings = app.Services.GetRequiredService<FakeBookings>();
        var idleGuest = await SeenAsync(app, await app.GuestAsync(), daysAgo: 31);
        var recentGuest = await SeenAsync(app, await app.GuestAsync(), daysAgo: 29);
        var guestWithBooking = await SeenAsync(app, await app.GuestAsync(), daysAgo: 31);
        var oldGuestWithBooking = await SeenAsync(app, await app.GuestAsync(), daysAgo: 91);
        var guestWithLateBooking = await SeenAsync(app, await app.GuestAsync(), daysAgo: 91);
        var guestWithUpcoming = await SeenAsync(app, await app.GuestAsync(), daysAgo: 91);
        var oldMember = await SeenAsync(app, await app.MemberAsync(name: "Forgotten Person", phone: "+201009998877"), daysAgo: 91);
        var recentMember = await SeenAsync(app, await app.MemberAsync(), daysAgo: 89);
        var staff = await SeenAsync(app, await app.StaffAsync(), daysAgo: 400);
        Book(guestWithBooking, 60);
        Book(oldGuestWithBooking, 120);
        Book(guestWithLateBooking, 10);
        Book(guestWithUpcoming, 100, upcoming: true);

        var report = await app.Services.GetRequiredService<RetentionJob>().RunAsync(CancellationToken.None);

        Assert.Equal((3, 0), (report.Accounts, report.Failures));
        var erased = await app.DbAsync(db => db.Users.Where(user => user.ErasedAt != null).Select(user => user.Id).ToListAsync());
        Assert.Equal(new[] { idleGuest, oldGuestWithBooking, oldMember }.Order(), erased.Order());
        Assert.All(new[] { recentGuest, guestWithBooking, guestWithLateBooking, guestWithUpcoming, recentMember, staff },
            kept => Assert.DoesNotContain(kept, erased));
        Assert.Empty(await app.FindTextAsync("Forgotten"));
        Assert.Empty(await app.FindTextAsync("9998877"));

        void Book(Guid customer, int daysAgo, bool upcoming = false) =>
            bookings.Rows.Add(new(Guid.NewGuid(), customer, "ML-0000-0000", app.Now.AddDays(-daysAgo), upcoming));
    }

    [Fact]
    public async Task Outside_the_demo_members_stay()
    {
        await using var app = await StartAsync(demo: false);
        var member = await SeenAsync(app, await app.MemberAsync(), daysAgo: 900);
        await SeenAsync(app, await app.GuestAsync(), daysAgo: 900);

        var report = await app.Services.GetRequiredService<RetentionJob>().RunAsync(CancellationToken.None);

        Assert.Equal(1, report.Accounts);
        Assert.True(await app.DbAsync(db => db.Users.AnyAsync(user => user.Id == member && user.ErasedAt == null)));
    }

    [Fact]
    public async Task AC5_contacts_audit_entries_and_ended_sessions_follow_their_own_periods()
    {
        await using var app = await StartAsync(demo: true);
        var admin = await app.StaffAsync();
        var now = app.Now;
        await app.DbAsync(async db =>
        {
            db.AuditEntries.AddRange(Entry(now.AddMonths(-12).AddDays(-1)), Entry(now.AddMonths(-12).AddDays(1)));
            await db.SaveChangesAsync();
            await db.UserSessions.Where(session => session.UserId == admin.UserId)
                .ExecuteUpdateAsync(set => set.SetProperty(session => session.ExpiresAt, now.AddDays(-2)));
        });

        var report = await app.Services.GetRequiredService<RetentionJob>().RunAsync(CancellationToken.None);

        Assert.Equal((3, 1, 1, 0), (report.StaleContacts, report.AuditEntries, report.EndedSessions, report.Failures));
        var cutoffs = Assert.Single(app.Services.GetRequiredService<FakeBookings>().StaleCalls);
        Assert.Equal(now.AddHours(-24), cutoffs.UnpaidBefore, TimeSpan.FromMinutes(1));
        Assert.Equal(now.AddDays(-30), cutoffs.EndedBefore, TimeSpan.FromMinutes(1));
        Assert.True(now.AddMonths(-12) < await app.DbAsync(db => db.AuditEntries.MinAsync(entry => entry.At)));
        Assert.Equal(
            new[] { ("retention.accounts", 0), ("retention.auditEntries", 1), ("retention.endedSessions", 1), ("retention.staleContacts", 3) },
            (await app.DbAsync(db => db.MaintenanceRuns.OrderBy(run => run.Kind).ToListAsync())).Select(run => (run.Kind, run.Count)));

        AuditEntry Entry(DateTimeOffset at) => new()
        {
            Id = Guid.CreateVersion7(at),
            At = at,
            ActorId = admin.UserId,
            ActorRole = StaffRoles.Admin,
            Action = "customer.view",
            SubjectKind = "customer",
            SubjectId = Guid.NewGuid().ToString(),
        };
    }

    [Fact]
    public async Task One_account_that_fails_does_not_stop_the_others_and_stays_due()
    {
        await using var app = await StartAsync(demo: true);
        var bookings = app.Services.GetRequiredService<FakeBookings>();
        var broken = await SeenAsync(app, await app.GuestAsync(), daysAgo: 60);
        await SeenAsync(app, await app.GuestAsync(), daysAgo: 50);
        await SeenAsync(app, await app.GuestAsync(), daysAgo: 40);
        bookings.Broken.Add(broken);
        var job = app.Services.GetRequiredService<RetentionJob>();

        var first = await job.RunAsync(CancellationToken.None);
        bookings.Broken.Clear();
        var second = await job.RunAsync(CancellationToken.None);

        Assert.Equal((2, 1), (first.Accounts, first.Failures));
        Assert.Equal((1, 0), (second.Accounts, second.Failures));
    }

    [Fact]
    public async Task The_job_runs_once_a_day_even_with_several_servers()
    {
        await using var app = await StartAsync(demo: true);
        app.Clock.SetUtcNow(new DateTimeOffset(2027, 3, 10, 0, 30, 0, TimeSpan.Zero));
        // Two workers, as if two servers shared the database.
        var workers = new[] { Worker(app), Worker(app) };

        var morning = await TestApp.RaceAsync(8, index => workers[index % 2].RunIfDueAsync(CancellationToken.None));
        app.Clock.Advance(TimeSpan.FromMinutes(20));
        var beforeTheHour = await workers[0].RunIfDueAsync(CancellationToken.None);
        app.Clock.Advance(TimeSpan.FromMinutes(20));
        var atTheHour = await TestApp.RaceAsync(8, index => workers[index % 2].RunIfDueAsync(CancellationToken.None));
        app.Clock.Advance(TimeSpan.FromHours(20));
        var laterThatDay = await workers[1].RunIfDueAsync(CancellationToken.None);

        Assert.Single(morning, report => report is not null);
        Assert.Null(beforeTheHour);
        Assert.Single(atTheHour, report => report is not null);
        Assert.Null(laterThatDay);
    }

    [Fact]
    public async Task The_daily_job_can_be_switched_off()
    {
        await using var app = await TestApp.StartAsync(settings => settings.Values["Retention:Enabled"] = "false");

        Assert.Null(await app.Services.GetRequiredService<RetentionWorker>().RunIfDueAsync(CancellationToken.None));
    }

    private static Task<TestApp> StartAsync(bool demo) => TestApp.StartAsync(settings =>
    {
        settings.Values["Demo:Enabled"] = demo ? "true" : "false";
        settings.Services = FakeBookings.Register;
    });

    private static RetentionWorker Worker(TestApp app) => new(
        app.Services.GetRequiredService<IServiceScopeFactory>(),
        app.Services.GetRequiredService<RetentionJob>(),
        app.Services.GetRequiredService<TimeProvider>(),
        app.Services.GetRequiredService<IOptions<RetentionOptions>>(),
        app.Services.GetRequiredService<IOptions<WorkerOptions>>(),
        NullLogger<RetentionWorker>.Instance);

    private static async Task<Guid> SeenAsync(TestApp app, TestClient person, int daysAgo)
    {
        var seen = app.Now.AddDays(-daysAgo);
        await app.DbAsync(db => db.Users.Where(user => user.Id == person.UserId)
            .ExecuteUpdateAsync(set => set.SetProperty(user => user.LastSeenAt, seen)));
        return person.UserId;
    }
}
