using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Panel;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Panel;

public sealed class CustomersApp() : TestApp(new TestAppSettings { Services = FakeBookings.Register });

public sealed class CustomersTests(CustomersApp app) : IClassFixture<CustomersApp>
{
    private FakeBookings Bookings => app.Services.GetRequiredService<FakeBookings>();

    [Theory]
    [InlineData("nour el-samahy")]
    [InlineData("SAMAHY")]
    [InlineData("+20 100 777 4321")]
    [InlineData("01007774321")]
    [InlineData("٠١٠٠٧٧٧٤٣٢١")]
    [InlineData("4321")]
    [InlineData("٤٣٢١")]
    public async Task AD2_search_finds_by_name_address_or_phone_and_masks_the_contact(string typed)
    {
        var admin = await app.StaffAsync();
        var customer = await SamahyAsync();

        var found = (await admin.PostAsync("customers/search", new { q = typed })).Read<Paged<PanelCustomer>>();

        var row = Assert.Single(found.Items, item => item.Id == customer.UserId);
        Assert.Equal("Nour El-Samahy", row.Name);
        Assert.Equal("n•••@maq3ad.test", row.EmailMasked);
        Assert.Equal("••• ••• 4321", row.PhoneMasked);
    }

    /// <summary>The list masks the address, so parts of it would confirm guesses just as with a number.</summary>
    [Fact]
    public async Task An_address_is_found_whole_and_in_no_other_way()
    {
        var admin = await app.StaffAsync();
        // Letters only, and a name that shares nothing with it, so that only the address could match.
        var local = $"zz{Letters()}";
        var customer = await app.MemberAsync($"{local}@maq3ad.test", name: "Nour El-Samahy");

        foreach (var typed in new[] { customer.Email!, customer.Email!.ToUpperInvariant(), $"  {customer.Email} " })
        {
            Assert.Equal([customer.UserId], await FoundAsync(typed));
        }

        foreach (var typed in new[]
        {
            local, "zz", $"{local}@", $"{local}@maq3ad", $"{local}@maq3ad.tes", $"{local[1..]}@maq3ad.test", "@maq3ad.test", "maq3ad.test",
            "%@maq3ad.test", $"{local}@maq3ad_test",
        })
        {
            Assert.DoesNotContain(customer.UserId, await FoundAsync(typed));
        }

        async Task<IEnumerable<Guid>> FoundAsync(string typed) =>
            (await admin.PostAsync("customers/search", new { q = typed, pageSize = 100 })).Read<Paged<PanelCustomer>>().Items.Select(item => item.Id);
    }

    /// <summary>Otherwise a few guesses would give the whole number away, without the entry that revealing it leaves.</summary>
    [Theory]
    [InlineData("0077")]
    [InlineData("7774")]
    [InlineData("0100")]
    [InlineData("321")]
    [InlineData("74321")]
    [InlineData("7774321")]
    [InlineData("1007774321")]
    [InlineData("+2010077743")]
    [InlineData("%4321")]
    public async Task No_other_part_of_a_phone_number_finds_anybody(string typed)
    {
        var admin = await app.StaffAsync();
        // An address without digits, so that only the number could match.
        var customer = await app.MemberAsync($"{Letters()}@maq3ad.test", name: "Nour El-Samahy", phone: "+201007774321");

        var found = (await admin.PostAsync("customers/search", new { q = typed, pageSize = 100 })).Read<Paged<PanelCustomer>>();

        Assert.DoesNotContain(found.Items, item => item.Id == customer.UserId);
    }

    [Fact]
    public async Task Arabic_names_are_found_however_they_are_spelled()
    {
        var admin = await app.StaffAsync();
        var member = await app.MemberAsync(name: "أسامة الهادي");

        foreach (var typed in new[] { "اسامه", "أسامة", "الهادى" })
        {
            var found = (await admin.PostAsync("customers/search", new { q = typed })).Read<Paged<PanelCustomer>>();
            Assert.Contains(found.Items, item => item.Id == member.UserId);
        }
    }

    [Theory]
    [InlineData("%")]
    [InlineData("_")]
    [InlineData("\\")]
    [InlineData("' OR 1=1 --")]
    public async Task Wildcards_and_quotes_are_plain_text(string typed)
    {
        var admin = await app.StaffAsync();
        await SamahyAsync();

        Assert.Empty((await admin.PostAsync("customers/search", new { q = typed })).Read<Paged<PanelCustomer>>().Items);
    }

    [Fact]
    public async Task Search_pages_and_leaves_out_staff_erased_and_merged_accounts()
    {
        var admin = await app.StaffAsync();
        var guest = await app.GuestAsync();
        var erased = await app.MemberAsync();
        (await admin.PostAsync($"customers/{erased.UserId}/erase", new { confirm = "ERASE", reason = "asked" })).Expect(204);
        var merged = await app.GuestAsync();
        var member = await app.MemberAsync();
        await app.UseAsync(services => services.GetRequiredService<AccountLifecycle>().MergeAsync(merged.UserId, member.UserId, default));

        var all = (await admin.PostAsync("customers/search", new { pageSize = 100 })).Read<Paged<PanelCustomer>>();
        var first = (await admin.PostAsync("customers/search", new { pageSize = 1 })).Read<Paged<PanelCustomer>>();

        var ids = all.Items.Select(item => item.Id).ToList();
        Assert.Contains(guest.UserId, ids);
        Assert.Contains(member.UserId, ids);
        Assert.DoesNotContain(admin.UserId, ids);
        Assert.DoesNotContain(erased.UserId, ids);
        Assert.DoesNotContain(merged.UserId, ids);
        Assert.Single(first.Items);
        Assert.Equal(all.Total, first.Total);
        (await admin.GetAsync($"customers/{admin.UserId}")).ExpectProblem(404, "not_found");
        (await admin.GetAsync($"customers/{erased.UserId}")).ExpectProblem(404, "not_found");
    }

    [Fact]
    public async Task AD3_opening_a_file_shows_the_bookings_and_leaves_an_entry_without_a_name()
    {
        var admin = await app.StaffAsync();
        var customer = await SamahyAsync();
        var latest = app.Now.AddHours(1);
        Bookings.Rows.Add(new(Guid.NewGuid(), customer.UserId, "ML-AAAA-BBBB", app.Now));
        Bookings.Rows.Add(new(Guid.NewGuid(), customer.UserId, "ML-CCCC-DDDD", latest));

        var response = await admin.GetAsync($"customers/{customer.UserId}");
        response.Expect(200);

        Assert.Equal(2, response.Json.GetProperty("bookings").GetInt32());
        Assert.Equal(latest, response.Json.GetProperty("lastActivityAt").GetDateTimeOffset(), TimeSpan.FromMilliseconds(1));
        Assert.Equal("ML-AAAA-BBBB", response.Json.GetProperty("pitchBookings")[0].GetProperty("code").GetString());
        Assert.Equal(0, response.Json.GetProperty("ticketOrders").GetArrayLength());
        Assert.Equal("••• ••• 4321", response.Json.GetProperty("phoneMasked").GetString());
        Assert.DoesNotContain("01007774321", response.Body);
        var entry = Assert.Single(await app.AuditOfAsync(customer.UserId));
        Assert.Equal(("customer.view", "customer", admin.UserId), (entry.Action, entry.SubjectKind, entry.ActorId));
        Assert.Null(entry.Summary);
        Assert.DoesNotContain(await app.FindTextAsync("Samahy"), column => column.StartsWith("AuditEntries", StringComparison.Ordinal));
    }

    [Fact]
    public async Task AD1_the_full_contact_is_revealed_one_at_a_time_and_audited()
    {
        var admin = await app.StaffAsync();
        var customer = await SamahyAsync();

        var contact = (await admin.PostAsync($"customers/{customer.UserId}/reveal")).Read<CustomerContactRevealed>();

        Assert.Equal(new CustomerContactRevealed(customer.Email, "+201007774321"), contact);
        Assert.Equal("customer.reveal", Assert.Single(await app.AuditOfAsync(customer.UserId)).Action);
        (await admin.PostAsync($"customers/{Guid.NewGuid()}/reveal")).ExpectProblem(404, "not_found");
    }

    [Fact]
    public async Task AD5_the_export_is_the_customers_own()
    {
        var admin = await app.StaffAsync();
        var customer = await SamahyAsync();
        Bookings.Rows.Add(new(Guid.NewGuid(), customer.UserId, "ML-EEEE-FFFF", app.Now));

        var response = await admin.PostAsync($"customers/{customer.UserId}/export");
        response.Expect(200);

        var own = await app.UseAsync(async services =>
            (await services.GetRequiredService<AccountLifecycle>().ExportAsync(customer.UserId, DataRequestChannels.Customer, default)).Value);
        Assert.Equal(own.Keys.Order(), response.Json.EnumerateObject().Select(property => property.Name).Order());
        Assert.Contains(customer.Email, response.Body);
        Assert.Contains("ML-EEEE-FFFF", response.Body);
        Assert.Equal("customer.export", Assert.Single(await app.AuditOfAsync(customer.UserId)).Action);
        Assert.Contains("no-store", response.Message.Headers.CacheControl!.ToString());
    }

    [Fact]
    public async Task AD5_erasing_from_the_panel_leaves_exactly_what_the_customers_own_erasure_leaves()
    {
        var admin = await app.StaffAsync();
        var byStaff = await app.MemberAsync(name: "Yassin Qandil", phone: "+201005550101");
        var byThemself = await app.MemberAsync(name: "Yassin Qandil", phone: "+201005550101");

        (await admin.PostAsync($"customers/{byStaff.UserId}/erase", new
        {
            confirm = "ERASE",
            reason = $"Yassin called from 0100 555 0101 and wrote from {byStaff.Email}",
        })).Expect(204);
        await app.UseAsync(services =>
            services.GetRequiredService<AccountLifecycle>().EraseAsync(byThemself.UserId, DataRequestChannels.Customer, default));

        Assert.Empty(await app.FindTextAsync("Yassin"));
        Assert.Empty(await app.FindTextAsync("Qandil"));
        Assert.Empty(await app.FindTextAsync("5550101"));
        Assert.Empty(await app.FindTextAsync(byStaff.Email));
        var rows = await app.DbAsync(db => db.Users.AsNoTracking()
            .Where(user => user.Id == byStaff.UserId || user.Id == byThemself.UserId)
            .Select(user => new { user.Name, user.Email, user.PhoneNumber, user.PasswordHash, user.Kind, Erased = user.ErasedAt != null })
            .ToListAsync());
        Assert.Equal(2, rows.Count);
        Assert.Single(rows.Distinct());
        (await byStaff.GetAsync("/api/app/v1/auth/session")).Expect(200);
        Assert.Null((await byStaff.GetAsync("/api/app/v1/auth/session")).Read<SessionInfo>().User);

        var entry = Assert.Single(await app.AuditOfAsync(byStaff.UserId));
        Assert.Equal(("customer.erase", "… called from … and wrote from …"), (entry.Action, entry.Summary));
        (await admin.PostAsync($"customers/{byStaff.UserId}/erase", new { confirm = "ERASE", reason = "again" })).ExpectProblem(404, "not_found");
    }

    [Fact]
    public async Task Erasing_needs_the_word_and_a_reason_and_is_all_or_nothing()
    {
        var admin = await app.StaffAsync();
        var customer = await SamahyAsync();
        var path = $"customers/{customer.UserId}/erase";

        (await admin.PostAsync(path, new { confirm = "erase", reason = "asked" })).ExpectInvalid("confirm");
        (await admin.PostAsync(path, new { confirm = "ERASE", reason = " " })).ExpectProblem(400, "validation_failed");
        Bookings.Broken.Add(customer.UserId);
        (await admin.PostAsync(path, new { confirm = "ERASE", reason = "asked" })).ExpectProblem(500, "internal_error");

        Assert.Empty(await app.AuditOfAsync(customer.UserId));
        Assert.Equal("Nour El-Samahy", (await admin.GetAsync($"customers/{customer.UserId}")).Json.GetProperty("name").GetString());
    }

    /// <summary>Unique, and without a digit that a search for a number could find.</summary>
    private static string Letters() =>
        string.Concat(Guid.NewGuid().ToString("N").Select(digit => (char)('a' + Convert.ToInt32(digit.ToString(), 16))));

    private Task<TestClient> SamahyAsync() =>
        app.MemberAsync($"nour.samahy-{Guid.NewGuid():N}@maq3ad.test", name: "Nour El-Samahy", phone: "+201007774321");
}
