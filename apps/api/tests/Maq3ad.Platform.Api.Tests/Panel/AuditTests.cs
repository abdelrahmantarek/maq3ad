using System.Globalization;
using Maq3ad.Platform.Api.Audit;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Panel;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Tests.Panel;

public sealed class AuditTests(SeededTestApp app) : IClassFixture<SeededTestApp>
{
    [Fact]
    public async Task Entries_come_newest_first_with_the_actors_name_and_only_the_subjects_id()
    {
        var admin = await app.StaffAsync();
        var customer = await app.MemberAsync(name: "Hidden Person");
        (await admin.GetAsync($"customers/{customer.UserId}")).Expect(200);
        (await admin.PostAsync($"customers/{customer.UserId}/reveal")).Expect(200);

        var response = await admin.GetAsync($"audit?actorId={admin.UserId}");
        var page = response.Read<Paged<AuditItem>>();

        Assert.Equal(["customer.reveal", "customer.view"], page.Items.Select(item => item.Action));
        Assert.All(page.Items, item => Assert.Equal(new AuditActor(admin.UserId, "Test admin", "admin"), item.Actor));
        Assert.All(page.Items, item => Assert.Equal(new AuditSubject("customer", customer.UserId.ToString(), null), item.Subject));
        Assert.DoesNotContain("Hidden", response.Body);
    }

    /// <summary>Two things made at the same time have nearly the same id, so the id tells nobody which one it was.</summary>
    [Fact]
    public async Task Entries_name_the_match_the_place_or_the_colleague_they_are_about()
    {
        var admin = await app.StaffAsync();
        var (home, away, match, pitch) = await app.DbAsync(async db =>
        {
            var row = await db.Matches.Include(x => x.HomeTeam).Include(x => x.AwayTeam).FirstAsync();
            return (row.HomeTeam.Name, row.AwayTeam.Name, row, await db.Pitches.FirstAsync());
        });
        var (stadium, facility, gone) = (match.StadiumId, pitch.FacilityId, Guid.NewGuid());
        await app.DbAsync(async db =>
        {
            Log("match.create", "match", match.Id, "2027-01-20 16:00Z");
            Log("match.reschedule", "match", match.Id, "kick-off 2027-01-20 22:30Z to 2027-07-01 16:00Z; sales paused");
            Log("stadium.update", "stadium", stadium, "names");
            Log("pitch.update", "pitch", pitch.Id, $"{pitch.Slug}: priceMinor");
            Log("facility.update", "facility", facility, "name");
            Log("staff.create", "staff", admin.UserId, "staff");
            // The block itself is gone; its entries still say which pitch it was on.
            Log("pitchBlock.delete", "pitchBlock", gone, $"{pitch.Slug} 2027-01-20 10:00 to 12:00");
            Log("match.cancel", "match", gone, "0 orders, 0.00 SAR refunded");
            await db.SaveChangesAsync();

            void Log(string action, string kind, Guid id, string summary) => db.AuditEntries.Add(new AuditEntry
            {
                Id = Guid.NewGuid(), At = app.Now, ActorId = admin.UserId, ActorRole = "admin", Action = action,
                SubjectKind = kind, SubjectId = id.ToString(), Summary = summary,
            });
        });

        var items = (await admin.GetAsync($"audit?actorId={admin.UserId}")).Read<Paged<AuditItem>>().Items.ToDictionary(item => item.Action);

        Assert.Equal(new Localized($"{home.Ar} × {away.Ar}", $"{home.En} v {away.En}"), items["match.create"].Subject.Name);
        Assert.Equal(await app.DbAsync(db => db.Stadiums.Where(row => row.Id == stadium).Select(row => row.Name).SingleAsync()), items["stadium.update"].Subject.Name);
        Assert.Equal(pitch.Name, items["pitch.update"].Subject.Name);
        Assert.Equal(await app.DbAsync(db => db.Facilities.Where(row => row.Id == facility).Select(row => row.Name).SingleAsync()), items["facility.update"].Subject.Name);
        Assert.Equal(new Localized("Test admin", "Test admin"), items["staff.create"].Subject.Name);
        Assert.Equal(pitch.Name, items["pitchBlock.delete"].Subject.Name);
        Assert.Null(items["match.cancel"].Subject.Name);

        // Instants read like every other time on the page, in summer too; the local times of a block already do.
        Assert.Equal("2027-01-20 18:00", items["match.create"].Summary);
        Assert.Equal("kick-off 2027-01-21 00:30 to 2027-07-01 19:00; sales paused", items["match.reschedule"].Summary);
        Assert.Equal($"{pitch.Slug} 2027-01-20 10:00 to 12:00", items["pitchBlock.delete"].Summary);
    }

    [Fact]
    public async Task Filters_narrow_by_action_and_by_local_day()
    {
        var admin = await app.StaffAsync();
        var customer = await app.MemberAsync();
        (await admin.GetAsync($"customers/{customer.UserId}")).Expect(200);
        (await admin.PostAsync($"customers/{customer.UserId}/reveal")).Expect(200);
        (await admin.PostAsync("staff", new { name = "Someone", email = $"{Guid.NewGuid():N}@maq3ad.test", role = "staff" })).Expect(201);
        var today = ZonedTime.LocalDate(app.Now, ZonedTime.Zone("Africa/Cairo"));

        Assert.Equal(3, await CountAsync(""));
        Assert.Equal(2, await CountAsync("&action=customer"));
        Assert.Equal(1, await CountAsync("&action=customer.view"));
        Assert.Equal(0, await CountAsync("&action=cust"));
        Assert.Equal(3, await CountAsync($"&from={Day(today)}&to={Day(today)}"));
        Assert.Equal(0, await CountAsync($"&from={Day(today.AddDays(1))}"));
        Assert.Equal(0, await CountAsync($"&to={Day(today.AddDays(-1))}"));
        (await admin.GetAsync("audit?from=yesterday")).ExpectInvalid("from");

        async Task<int> CountAsync(string filter) =>
            (await admin.GetAsync($"audit?actorId={admin.UserId}{filter}")).Read<Paged<AuditItem>>().Total;

        static string Day(DateOnly date) => date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    }

    [Theory]
    [InlineData("POST")]
    [InlineData("PUT")]
    [InlineData("PATCH")]
    [InlineData("DELETE")]
    public async Task Nobody_writes_to_the_log_through_the_panel(string method)
    {
        var admin = await app.StaffAsync(StaffRoles.Admin);

        Assert.Contains((await admin.SendAsync(new HttpMethod(method), "audit", new { })).Status, new[] { 404, 405 });
    }
}
