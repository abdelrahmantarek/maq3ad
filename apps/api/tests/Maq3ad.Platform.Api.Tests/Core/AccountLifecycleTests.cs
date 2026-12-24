using System.Text.Json;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Payments;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Core;

public sealed class AccountLifecycleTests(ProbeApp app) : IClassFixture<ProbeApp>
{
    [Fact]
    public async Task AC4_erasing_leaves_no_trace_of_the_person()
    {
        var member = await app.MemberAsync("nadia.erase@maq3ad.test", name: "Nadia Traceable", phone: "+201009998887");
        await RunAsync(member.UserId, "customer");

        foreach (var trace in new[] { "nadia.erase", "Traceable", "1009998887" })
        {
            Assert.Empty(await app.FindTextAsync(trace));
        }

        (await member.GetAsync("probe/me")).ExpectProblem(401, "unauthenticated");
        var row = await app.DbAsync(db => db.Users.SingleAsync(user => user.Id == member.UserId));
        Assert.NotNull(row.ErasedAt);
        Assert.Null(row.PasswordHash);

        // AC-7: that it happened is on record, who it was is not.
        Assert.True(await app.DbAsync(db => db.DataRequests.AnyAsync(request =>
            request.Kind == "erasure" && request.Channel == "customer" && request.Outcome == "done")));

        // The address is free again.
        await app.MemberAsync("nadia.erase@maq3ad.test");
    }

    [Fact]
    public async Task An_account_is_erased_once_and_staff_never()
    {
        var guest = await app.GuestAsync();
        var staff = await app.StaffAsync();

        Assert.False((await RunAsync(guest.UserId, "customer")).Failed);
        Assert.Equal("not_found", (await RunAsync(guest.UserId, "customer")).Error!.Code);
        Assert.Equal("not_found", (await RunAsync(staff.UserId, "staff")).Error!.Code);
        (await staff.GetAsync("probe/staff")).Expect(200);
    }

    [Fact]
    public async Task Merging_moves_what_the_guest_had_and_closes_the_guest()
    {
        var guest = await app.GuestAsync();
        var member = await app.MemberAsync();
        await app.UseAsync(services => services.GetRequiredService<IConsentLog>().AcceptAsync(
            guest.UserId, new Acceptance(true, "2026-12-24.2"), ConsentSources.Pitch, null, "ar", CancellationToken.None));
        var payment = await app.DbAsync(async db =>
        {
            var row = PaymentsTests.NewPayment(app.Now);
            row.CustomerId = guest.UserId;
            db.Payments.Add(row);
            await db.SaveChangesAsync();
            return row.Id;
        });

        await app.UseAsync(services => services.GetRequiredService<AccountLifecycle>()
            .MergeAsync(guest.UserId, member.UserId, CancellationToken.None));

        Assert.Equal(member.UserId, await app.DbAsync(db =>
            db.Payments.Where(row => row.Id == payment).Select(row => row.CustomerId!.Value).SingleAsync()));
        (await guest.GetAsync("probe/me")).ExpectProblem(401, "unauthenticated");
        (await member.GetAsync("probe/me")).Expect(200);

        var export = await ExportAsync(member.UserId);
        Assert.Equal(2, export.GetProperty("account").GetProperty("consents").GetArrayLength());
        Assert.Equal(payment, export.GetProperty("payments")[0].GetProperty("id").GetGuid());
    }

    [Fact]
    public async Task Only_a_guest_can_be_merged_and_only_into_a_member()
    {
        var first = await app.MemberAsync();
        var second = await app.MemberAsync();

        await app.UseAsync(services => services.GetRequiredService<AccountLifecycle>()
            .MergeAsync(first.UserId, second.UserId, CancellationToken.None));

        (await first.GetAsync("probe/me")).Expect(200);
        Assert.Null(await app.DbAsync(db => db.Users.Where(user => user.Id == first.UserId).Select(user => user.MergedIntoId).SingleAsync()));
    }

    [Fact]
    public async Task AC6_every_source_writes_its_section()
    {
        var member = await app.MemberAsync(name: "Export Me", phone: "+201001112223");

        var export = await ExportAsync(member.UserId);

        await app.UseAsync(services =>
        {
            var sections = services.GetServices<IAccountDataSource>().Select(source => source.Section).ToList();
            Assert.Equal(sections.Count, sections.Distinct().Count());
            Assert.All(sections, section => Assert.True(export.TryGetProperty(section, out _), $"Missing section {section}"));
            return Task.CompletedTask;
        });
        var profile = export.GetProperty("account").GetProperty("profile");
        Assert.Equal("Export Me", profile.GetProperty("name").GetString());
        Assert.Equal("+201001112223", profile.GetProperty("phone").GetString());
    }

    private Task<Errors.Result> RunAsync(Guid user, string channel) => app.UseAsync(services =>
        services.GetRequiredService<AccountLifecycle>().EraseAsync(user, channel, CancellationToken.None));

    private Task<JsonElement> ExportAsync(Guid user) => app.UseAsync(async services =>
    {
        var export = await services.GetRequiredService<AccountLifecycle>()
            .ExportAsync(user, DataRequestChannels.Customer, CancellationToken.None);
        return JsonSerializer.SerializeToElement(export.Value, Json.Options);
    });
}
