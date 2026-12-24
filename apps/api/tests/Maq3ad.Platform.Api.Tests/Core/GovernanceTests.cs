using Maq3ad.Platform.Api.Audit;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Demo;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Core;

/// <summary>Consents, the audit log, demo mode and the reach of erasure.</summary>
public sealed class GovernanceTests(TestApp app) : IClassFixture<TestApp>
{
    private static readonly Acceptance Accepted = new(true, "2026-12-24.2");

    [Fact]
    public async Task AC2_each_consent_is_a_row_with_version_language_and_time()
    {
        var guest = await app.GuestAsync();
        var order = Guid.CreateVersion7();

        var version = await app.UseAsync(services => services.GetRequiredService<IConsentLog>().AcceptAsync(
            guest.UserId, Accepted, ConsentSources.Tickets, order, "en", CancellationToken.None));

        Assert.Equal("2026-12-24.2", version.Value);
        var rows = await app.DbAsync(db => db.ConsentRecords.Where(row => row.UserId == guest.UserId).ToListAsync());
        Assert.Equal(["adult", "terms"], rows.Select(row => row.Kind).Order());
        Assert.All(rows, row => Assert.Equal(
            (true, "2026-12-24.2", "en", "tickets", order), (row.Granted, row.TextVersion, row.Language, row.Source, row.SubjectId!.Value)));
    }

    [Fact]
    public async Task AC2_the_database_refuses_to_change_a_consent_or_an_audit_entry()
    {
        var staff = await app.StaffAsync();
        await app.UseAsync(services => services.GetRequiredService<IConsentLog>().RecordMarketingAsync(
            staff.UserId, true, ConsentSources.Account, "ar", CancellationToken.None));
        await RecordAuditAsync(staff.UserId);

        await Assert.ThrowsAnyAsync<Exception>(() => app.DbAsync(db =>
            db.ConsentRecords.ExecuteUpdateAsync(set => set.SetProperty(row => row.Granted, false))));
        await Assert.ThrowsAnyAsync<Exception>(() => app.DbAsync(db => db.ConsentRecords.ExecuteDeleteAsync()));
        await Assert.ThrowsAnyAsync<Exception>(() => app.DbAsync(db =>
            db.AuditEntries.ExecuteUpdateAsync(set => set.SetProperty(row => row.Action, "nothing"))));
    }

    [Theory]
    [InlineData(false, "2026-12-24.2", "validation_failed")]
    [InlineData(true, "2025-01", "terms_outdated")]
    public async Task An_acceptance_must_be_ticked_and_current(bool terms, string version, string code)
    {
        var result = await app.UseAsync(services => Task.FromResult(
            services.GetRequiredService<IConsentLog>().Check(new Acceptance(terms, version))));

        Assert.Equal(code, result.Error!.Code);
        if (code == "terms_outdated")
        {
            Assert.Equal("2026-12-24.2", result.Error.Params!["current"]);
        }
    }

    [Theory]
    [InlineData("false", "DE", null, "transfer_consent_required")]
    [InlineData("false", "DE", false, "transfer_consent_required")]
    [InlineData("false", "DE", true, null)]
    [InlineData("false", "SA", null, null)]
    [InlineData("true", "DE", null, null)]
    public async Task AC3_storing_data_abroad_needs_its_own_consent(string demo, string region, bool? transfer, string? code)
    {
        await using var abroad = await TestApp.StartAsync(settings =>
        {
            settings.Values["Demo:Enabled"] = demo;
            settings.Values["Legal:DataRegion"] = region;
        });

        var session = (await abroad.Visitor().GetAsync("auth/session")).Read<SessionInfo>();
        var result = await abroad.UseAsync(services => Task.FromResult(
            services.GetRequiredService<IConsentLog>().Check(Accepted with { DataTransfer = transfer })));

        Assert.Equal(region, session.Legal.DataCountry);
        Assert.Equal(demo == "false" && region != "SA", session.Legal.TransferConsentRequired);
        Assert.Equal(code, result.Error?.Code);
    }

    [Fact]
    public async Task Staff_actions_are_audited_with_ids_only()
    {
        var staff = await app.StaffAsync(StaffRoles.Staff);
        await RecordAuditAsync(staff.UserId);

        var entry = await app.DbAsync(db => db.AuditEntries.SingleAsync(row => row.ActorId == staff.UserId));

        Assert.Equal(("staff", "customer.view", "customer"), (entry.ActorRole, entry.Action, entry.SubjectKind));
        await Assert.ThrowsAsync<InvalidOperationException>(() => app.UseAsync(services =>
            services.GetRequiredService<IAuditLog>().RecordAsync("customer.view", "customer", Guid.NewGuid())));
    }

    [Fact]
    public async Task AC1_demo_mode_replaces_everything_a_person_typed()
    {
        await using var demoApp = await TestApp.StartAsync(settings => settings.Values["Demo:Enabled"] = "true");
        var demo = demoApp.Services.GetRequiredService<IDemoMode>();

        var stored = demo.Contact(new Contact("Mona Real", "+201001234567"), "en");

        Assert.True((await demoApp.Visitor().GetAsync("auth/session")).Read<SessionInfo>().Demo);
        Assert.Contains(stored.Name, new[] { "Guest", "Visitor", "Fan", "Player" });
        Assert.Contains(demo.Name("منى", "ar"), new[] { "ضيف", "زائر", "مشجّع", "لاعب" });
        Assert.Matches("^\\+447700900\\d{3}$", stored.Phone);
        Assert.Equal(stored.Phone, Phones.Normalize(stored.Phone));
        Assert.Null(demo.Phone(null));
        Assert.Null(demo.FreeText("call Mona"));
        Assert.True(demo.AcceptsEmail("fan@example.com"));
        Assert.True(demo.AcceptsEmail("fan@Maq3ad.TEST"));
        Assert.False(demo.AcceptsEmail("fan@mail.com"));
        Assert.False(demo.AcceptsEmail("fan@notexample.com"));
        Assert.False(demo.AcceptsEmail("fan@example.com.evil.net"));
    }

    [Fact]
    public async Task AC1_demo_mode_is_on_outside_development_unless_switched_off()
    {
        await using var live = await TestApp.StartAsync(settings =>
        {
            settings.Environment = "Production";
            settings.Values["Demo:Enabled"] = null;
        });

        Assert.True((await live.Visitor().GetAsync("auth/session")).Read<SessionInfo>().Demo);
        Assert.False(app.Services.GetRequiredService<IDemoMode>().Enabled);
    }

    [Fact]
    public async Task AC6_every_entity_with_personal_data_has_exactly_one_source()
    {
        await app.UseAsync(services =>
        {
            var covered = services.GetServices<IAccountDataSource>().SelectMany(source => source.Covers).ToList();
            var personal = services.GetRequiredService<PlatformDbContext>().Model.GetEntityTypes()
                .Where(type => Texts(type).Any(IsMarkedPersonal)).Select(type => type.ClrType).ToList();

            Assert.Contains(typeof(AppUser), personal);
            Assert.All(personal, type => Assert.True(covered.Count(candidate => candidate == type) == 1,
                $"{type.Name} has [PersonalData] columns; exactly one IAccountDataSource must list it in Covers."));
            return Task.CompletedTask;
        });
    }

    [Fact]
    public async Task AC6_phones_and_addresses_are_marked_as_personal()
    {
        await app.UseAsync(services =>
        {
            var unmarked = services.GetRequiredService<PlatformDbContext>().Model.GetEntityTypes()
                .SelectMany(Texts)
                .Where(property => property.Name.Contains("Phone", StringComparison.Ordinal) || property.Name.Contains("Email", StringComparison.Ordinal))
                .Where(property => !IsMarkedPersonal(property))
                .Select(property => $"{property.DeclaringType.DisplayName()}.{property.Name}")
                .Where(name => !name.EndsWith(".NormalizedEmail", StringComparison.Ordinal))
                .ToList();

            Assert.True(unmarked.Count == 0, $"Mark with [PersonalData]: {string.Join(", ", unmarked)}");
            return Task.CompletedTask;
        });
    }

    private static IEnumerable<IProperty> Texts(ITypeBase type) =>
        type.GetProperties().Where(property => property.ClrType == typeof(string))
            .Concat(type.GetComplexProperties().SelectMany(complex => Texts(complex.ComplexType)));

    private static bool IsMarkedPersonal(IProperty property) =>
        property.PropertyInfo?.IsDefined(typeof(PersonalDataAttribute), inherit: true) == true;

    /// <summary>Records an entry the way a panel request of this staff member would.</summary>
    private Task RecordAuditAsync(Guid staffId) => app.UseAsync(async services =>
    {
        var db = services.GetRequiredService<PlatformDbContext>();
        var user = await db.Users.AsNoTracking().SingleAsync(row => row.Id == staffId);
        var session = await db.UserSessions.AsNoTracking().FirstAsync(row => row.UserId == staffId);
        var accessor = services.GetRequiredService<IHttpContextAccessor>();
        accessor.HttpContext = new DefaultHttpContext { User = SessionClaims.Principal(user, session) };
        try
        {
            await services.GetRequiredService<IAuditLog>().RecordAsync("customer.view", "customer", Guid.NewGuid());
        }
        finally
        {
            accessor.HttpContext = null;
        }
    });
}
