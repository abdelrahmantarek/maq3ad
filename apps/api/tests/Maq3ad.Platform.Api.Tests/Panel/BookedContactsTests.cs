using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Panel;
using Maq3ad.Platform.Api.Tests.Harness;
using Maq3ad.Platform.Api.Tests.Pitches;
using Maq3ad.Platform.Api.Tests.Ticketing;
using Maq3ad.Platform.Api.Ticketing;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Tests.Panel;

/// <summary>
/// Guests type their name and phone for a booking and have none on their account. Staff still have to
/// find them, or nobody could answer when one asks for their data.
/// </summary>
public sealed class BookedContactsTests(TicketingApp app) : PitchTest(app), IClassFixture<TicketingApp>
{
    private const string Pitch = "pitch";
    private const string Match = "match";

    private int nextSeat = 1;

    [Theory]
    [InlineData(Pitch, "Farida Sample", "+201007776101")]
    [InlineData(Match, "Selim Sample", "+201007776202")]
    public async Task A_guest_who_booked_is_shown_found_and_revealed(string kind, string name, string phone)
    {
        var admin = await app.StaffAsync();
        var guest = await app.GuestAsync();
        var before = await RowAsync(admin, guest);
        Assert.Equal((null, null), (before.Name, before.PhoneMasked));

        await BookAsync(kind, guest, name, phone);

        var list = await admin.PostAsync("customers/search", new { pageSize = 100 });
        var row = list.Read<Paged<PanelCustomer>>().Items.Single(item => item.Id == guest.UserId);
        var file = await admin.GetAsync($"customers/{guest.UserId}");
        Assert.Equal(("guest", name, null, $"••• ••• {phone[^4..]}"), (row.Kind, row.Name, row.EmailMasked, row.PhoneMasked));
        Assert.Equal((name, row.PhoneMasked), (file.Text("name"), file.Text("phoneMasked")));
        Assert.DoesNotContain(phone[1..], list.Body + file.Body);

        foreach (var typed in new[] { phone, $"0{phone[3..]}", phone[^4..], name, name[..5].ToUpperInvariant() })
        {
            Assert.True(await FindsAsync(admin, typed, guest), $"'{typed}' did not find the guest.");
        }

        foreach (var typed in new[] { phone[^5..], phone[^7..], phone[^6..^2], phone[1..], "Somebody Else" })
        {
            Assert.False(await FindsAsync(admin, typed, guest), $"'{typed}' found the guest.");
        }

        Assert.DoesNotContain(await app.AuditOfAsync(guest.UserId), entry => entry.Action == "customer.reveal");
        Assert.Equal(new CustomerContactRevealed(null, phone), (await admin.PostAsync($"customers/{guest.UserId}/reveal")).Read<CustomerContactRevealed>());
        var entry = Assert.Single(await app.AuditOfAsync(guest.UserId), entry => entry.Action == "customer.reveal");
        Assert.Equal((admin.UserId, null), (entry.ActorId, entry.Summary));
    }

    /// <summary>The search tells no more than the list, so an older name or number finds nobody.</summary>
    [Theory]
    [InlineData(Pitch, Match)]
    [InlineData(Match, Pitch)]
    [InlineData(Pitch, Pitch)]
    public async Task The_newest_booking_counts_whatever_it_was_for(string first, string second)
    {
        var admin = await app.StaffAsync();
        var guest = await app.GuestAsync();
        await BookAsync(first, guest, "Older Sample", "+201007776303");
        app.Clock.Advance(TimeSpan.FromMinutes(1));
        await BookAsync(second, guest, "Newer Sample", "+201007776404");

        var row = await RowAsync(admin, guest);

        Assert.Equal(("Newer Sample", "••• ••• 6404"), (row.Name, row.PhoneMasked));
        Assert.True(await FindsAsync(admin, "newer sample", guest) && await FindsAsync(admin, "6404", guest));
        Assert.False(await FindsAsync(admin, "older sample", guest) || await FindsAsync(admin, "6303", guest));
        Assert.Equal("+201007776404", (await admin.PostAsync($"customers/{guest.UserId}/reveal")).Read<CustomerContactRevealed>().Phone);
    }

    [Fact]
    public async Task Two_bookings_of_the_same_moment_are_one_contact()
    {
        var admin = await app.StaffAsync();
        var guest = await app.GuestAsync();
        await BookAsync(Pitch, guest, "Twin One", "+201007776505");
        await BookAsync(Match, guest, "Twin Two", "+201007776606");
        var at = app.Now;
        await app.DbAsync(db => db.TicketOrders.Where(order => order.UserId == guest.UserId)
            .ExecuteUpdateAsync(set => set.SetProperty(order => order.CreatedAt, at)));
        await app.DbAsync(db => db.PitchBookings.Where(booking => booking.CustomerId == guest.UserId)
            .ExecuteUpdateAsync(set => set.SetProperty(booking => booking.CreatedAt, at)));

        var row = await RowAsync(admin, guest);

        Assert.Contains((row.Name!, row.PhoneMasked!), new[] { ("Twin One", "••• ••• 6505"), ("Twin Two", "••• ••• 6606") });
        Assert.True(await FindsAsync(admin, row.Name!, guest));
        Assert.Equal(1, new[] { await FindsAsync(admin, "Twin One", guest), await FindsAsync(admin, "Twin Two", guest) }.Count(found => found));
    }

    [Fact]
    public async Task What_the_account_says_comes_first_and_only_what_is_missing_is_filled_in()
    {
        var admin = await app.StaffAsync();
        var complete = await app.MemberAsync(name: "Account Holder", phone: "+201007776707");
        var withoutPhone = await app.MemberAsync(name: "Account Owner");
        await BookAsync(Pitch, complete, "Friend Sample", "+201007776808");
        await BookAsync(Match, withoutPhone, "Cousin Sample", "+201007776909");

        var (first, second) = (await RowAsync(admin, complete), await RowAsync(admin, withoutPhone));

        Assert.Equal(("Account Holder", "••• ••• 6707"), (first.Name, first.PhoneMasked));
        Assert.Equal(("Account Owner", "••• ••• 6909"), (second.Name, second.PhoneMasked));
        Assert.False(await FindsAsync(admin, "Friend Sample", complete) || await FindsAsync(admin, "6808", complete));
        Assert.False(await FindsAsync(admin, "Cousin Sample", withoutPhone));
        Assert.True(await FindsAsync(admin, "6909", withoutPhone));
        Assert.Equal("+201007776707", (await admin.PostAsync($"customers/{complete.UserId}/reveal")).Read<CustomerContactRevealed>().Phone);
        Assert.Equal(
            new CustomerContactRevealed(withoutPhone.Email, "+201007776909"),
            (await admin.PostAsync($"customers/{withoutPhone.UserId}/reveal")).Read<CustomerContactRevealed>());
    }

    [Fact]
    public async Task A_contact_that_was_removed_from_a_booking_does_not_come_back()
    {
        var admin = await app.StaffAsync();
        var guest = await app.GuestAsync();
        await BookAsync(Match, guest, "Kept Sample", "+201007777101");
        app.Clock.Advance(TimeSpan.FromMinutes(1));
        await BookAsync(Pitch, guest, "Gone Sample", "+201007777202");

        await app.DbAsync(db => db.PitchBookings.Where(booking => booking.CustomerId == guest.UserId).ExecuteUpdateAsync(
            set => set.SetProperty(booking => booking.ContactName, (string?)null).SetProperty(booking => booking.ContactPhone, (string?)null)));
        Assert.Equal("Kept Sample", (await RowAsync(admin, guest)).Name);
        Assert.False(await FindsAsync(admin, "7202", guest));

        await app.DbAsync(db => db.TicketOrders.Where(order => order.UserId == guest.UserId).ExecuteUpdateAsync(
            set => set.SetProperty(order => order.ContactName, (string?)null).SetProperty(order => order.ContactPhone, (string?)null)));
        var row = await RowAsync(admin, guest);
        Assert.Equal((null, null), (row.Name, row.PhoneMasked));
        Assert.False(await FindsAsync(admin, "Kept Sample", guest) || await FindsAsync(admin, "7101", guest));
        Assert.Equal(new CustomerContactRevealed(null, null), (await admin.PostAsync($"customers/{guest.UserId}/reveal")).Read<CustomerContactRevealed>());
    }

    /// <summary>Staff now read a guest's name in the list, so they also write it into the reason.</summary>
    [Fact]
    public async Task AC4_erasing_a_guest_also_takes_the_names_of_their_bookings_out_of_the_reason()
    {
        var admin = await app.StaffAsync();
        var guest = await app.GuestAsync();
        await BookAsync(Pitch, guest, "Zubaida Formerly", "+201007777303");
        app.Clock.Advance(TimeSpan.FromMinutes(1));
        await BookAsync(Match, guest, "Ghalia Presently", "+201007777404");

        (await admin.PostAsync($"customers/{guest.UserId}/erase", new { confirm = "ERASE", reason = "Ghalia, earlier Zubaida, asked by phone" }))
            .Expect(204);

        foreach (var trace in new[] { "Zubaida", "Formerly", "Ghalia", "Presently", "7777303", "7777404" })
        {
            Assert.Empty(await app.FindTextAsync(trace));
        }

        Assert.Equal("…, earlier …, asked by phone", (await app.AuditOfAsync(guest.UserId)).Single(entry => entry.Action == "customer.erase").Summary);
        Assert.False(await FindsAsync(admin, "Ghalia", guest) || await FindsAsync(admin, "7404", guest));
        (await admin.GetAsync($"customers/{guest.UserId}")).ExpectProblem(404, "not_found");
    }

    /// <summary>Through the site, the way a guest does it.</summary>
    private async Task BookAsync(string kind, TestClient customer, string name, string phone)
    {
        if (kind == Match)
        {
            var match = await app.MatchAsync();
            (await app.HoldAsync(customer, match, nextSeat++)).Expect(200);
            (await app.PlaceAsync(customer, match, contact: new { name, phone })).Read<TicketOrderInfo>(201);
            return;
        }

        var held = await HoldAsync(customer, await PitchAsync(), Local("2027-01-20 10:00"));
        (await customer.PostAsync($"pitch-bookings/{held.Id}/checkout", CheckoutBody(name: name, phone: phone))).Expect(200);
    }

    private static async Task<PanelCustomer> RowAsync(TestClient admin, TestClient customer) =>
        (await admin.PostAsync("customers/search", new { pageSize = 100 })).Read<Paged<PanelCustomer>>().Items.Single(item => item.Id == customer.UserId);

    private static async Task<bool> FindsAsync(TestClient admin, string typed, TestClient customer) =>
        (await admin.PostAsync("customers/search", new { q = typed, pageSize = 100 })).Read<Paged<PanelCustomer>>().Items.Any(item => item.Id == customer.UserId);
}
