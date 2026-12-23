using System.Globalization;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Panel;
using Maq3ad.Platform.Api.Tests.Harness;

namespace Maq3ad.Platform.Api.Tests.Panel;

public sealed class AuditTests(TestApp app) : IClassFixture<TestApp>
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
