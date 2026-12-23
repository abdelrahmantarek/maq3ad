using System.Text.Json;
using Maq3ad.Platform.Api.Audit;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Pitches;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Pitches;

/// <summary>What staff do for people who ask them to correct or to erase the contact on a booking.</summary>
public sealed class PitchContactTests(TestApp app) : PitchTest(app), IClassFixture<TestApp>
{
    private const string NewPhone = "+201007654321";

    private static readonly DateTimeOffset Ten = Local("2027-01-20 10:00");

    private static object Contact(long? version, string name = "Nour Corrected", string phone = NewPhone) => new { name, phone, version };

    private static object Erase(string reason = "Asked for it at the desk") => new { confirm = "ERASE", reason };

    private static Task<ApiResponse> CorrectAsync(TestClient staff, Guid id, object body) => staff.PatchAsync($"pitch-bookings/{id}/contact", body);

    private static Task<ApiResponse> EraseAsync(TestClient staff, Guid id, object? body = null) =>
        staff.PostAsync($"pitch-bookings/{id}/erase-contact", body ?? Erase());

    private static async Task<int> FoundAsync(TestClient staff, Guid pitchId, string q) =>
        (await staff.PostAsync("pitch-bookings/search", new { q, pitchId })).At("items").GetArrayLength();

    private Task<List<AuditEntry>> AuditAsync(Guid bookingId, string action) => App.DbAsync(db => db.AuditEntries.AsNoTracking()
        .Where(row => row.SubjectId == bookingId.ToString() && row.Action == action).ToListAsync());

    private Task<int> RequestsAsync(string kind) => App.DbAsync(db => db.DataRequests.CountAsync(row => row.Kind == kind && row.Channel == "staff"));

    private async Task<(Guid Id, string Code, long Version)> WalkInAsync(
        TestClient staff, Guid pitchId, DateTimeOffset startsAt, string name = "Walk In", string phone = "+447700900222", string? note = null)
    {
        var made = await staff.PostAsync("pitch-bookings", ManualBody(pitchId, startsAt, paid: true, name: name, note: note, phone: phone));
        made.Expect(201);
        return (made.At("id").GetGuid(), made.Text("code")!, made.Number("version"));
    }

    [Fact]
    public async Task Staff_correct_the_contact_of_a_booking()
    {
        var pitch = await PitchAsync();
        var (staff, guest) = (await App.StaffAsync(StaffRoles.Staff), await App.GuestAsync());
        var held = await HoldAsync(guest, pitch, Ten);
        var typed = CheckoutBody(name: "Nuor Misspelt", phone: "+447700900345", note: "Two balls");
        var pending = (await guest.PostAsync($"pitch-bookings/{held.Id}/checkout", typed)).Read<PitchBookingView>();
        (await PayAsync(guest, pending)).Expect(200);
        var before = await ReadAsync(guest, held.Id);
        var noted = await RequestsAsync("rectification");

        var corrected = await CorrectAsync(staff, held.Id, Contact(before.Version, "  Nour Corrected ", "0100 765 4321"));

        corrected.Expect(200);
        Assert.Equal(("Nour Corrected", "••• ••• 4321"), (corrected.Text("customer.name"), corrected.Text("customer.phoneMasked")));
        Assert.Equal(("confirmed", before.Pricing.TotalMinor, "Two balls", before.Version + 1L),
            (corrected.Text("status"), corrected.Number("totalMinor"), corrected.Text("note"), corrected.Number("version")));
        Assert.DoesNotContain("1007654321", corrected.Body);
        // The customer sees it on the booking, and nothing remembers what was there before.
        Assert.Equal(new Contact("Nour Corrected", NewPhone), (await ReadAsync(guest, held.Id)).Contact);
        Assert.Empty(await App.FindTextAsync("Misspelt"));
        Assert.Empty(await App.FindTextAsync("7700900345"));
        Assert.Equal((1, 0), (await FoundAsync(staff, pitch, "4321"), await FoundAsync(staff, pitch, "0345")));
        var entry = Assert.Single(await AuditAsync(held.Id, "pitchBooking.correctContact"));
        Assert.Equal((staff.UserId, before.Code, null), (entry.ActorId, entry.SubjectCode, entry.Summary));
        Assert.Equal(noted + 1, await RequestsAsync("rectification"));

        // Also for a booking that is over.
        App.Clock.SetUtcNow(before.EndsAt.AddDays(1));
        staff = await App.StaffAsync(StaffRoles.Staff);
        (await CorrectAsync(staff, held.Id, Contact(corrected.Number("version"), "Nour Again"))).Expect(200);
        Assert.Equal("Nour Again", (await ReadAsync(guest, held.Id)).Contact!.Name);
    }

    [Fact]
    public async Task A_correction_is_checked_like_the_contact_of_a_new_booking()
    {
        var staff = await App.StaffAsync();
        var booking = await WalkInAsync(staff, await PitchAsync(), Ten);

        var refused = await CorrectAsync(staff, booking.Id, new { name = " ", phone = "12" });
        refused.ExpectInvalid("name", "required");
        refused.ExpectInvalid("phone", "invalid_phone");
        refused.ExpectInvalid("version", "required");
        (await CorrectAsync(staff, booking.Id, Contact(booking.Version, new string('n', 81)))).ExpectInvalid("name");
        (await CorrectAsync(staff, booking.Id, Contact(booking.Version + 1))).ExpectProblem(409, "version_conflict");
        (await CorrectAsync(staff, Guid.NewGuid(), Contact(0))).ExpectProblem(404, "not_found");
        (await CorrectAsync(await App.GuestAsync(), booking.Id, Contact(booking.Version))).ExpectProblem(404, "not_found");

        Assert.Equal("Walk In", (await staff.GetAsync($"pitch-bookings/{booking.Id}")).Text("customer.name"));
        Assert.Empty(await AuditAsync(booking.Id, "pitchBooking.correctContact"));
    }

    [Fact]
    public async Task A_booking_without_a_person_does_not_get_a_new_one()
    {
        var pitch = await PitchAsync();
        var (staff, guest) = (await App.StaffAsync(), await App.GuestAsync());
        var held = await HoldAsync(guest, pitch, Ten.AddHours(3));
        var erased = await WalkInAsync(staff, pitch, Ten);
        (await EraseAsync(staff, erased.Id)).Expect(200);
        var account = await ConfirmAsync(guest, pitch, Ten.AddHours(1));
        var old = await WalkInAsync(staff, pitch, Ten.AddHours(2));
        await App.UseAsync(async services =>
        {
            var lifecycle = services.GetRequiredService<AccountLifecycle>();
            Assert.False((await lifecycle.EraseAsync(guest.UserId, DataRequestChannels.Customer, CancellationToken.None)).Failed);
            return await lifecycle.EraseStaleAsync(new StaleCutoffs(Ten.AddDays(1), Ten.AddDays(1)), CancellationToken.None);
        });

        foreach (var id in new[] { held.Id, erased.Id, account.Id, old.Id })
        {
            var now = await staff.GetAsync($"pitch-bookings/{id}");
            Assert.Equal(JsonValueKind.Null, now.At("customer").ValueKind);
            (await CorrectAsync(staff, id, Contact(now.Number("version"), "Nobody Again"))).ExpectProblem(409, "contact_erased");
        }

        Assert.Empty(await App.FindTextAsync("Nobody Again"));
    }

    [Fact]
    public async Task An_admin_erases_the_contact_of_a_booking_without_an_account()
    {
        var pitch = await PitchAsync();
        var admin = await App.StaffAsync(StaffRoles.Admin);
        var made = await WalkInAsync(admin, pitch, Ten.AddHours(-1), "Zenobia Forgettable", "+447700900567", note: "Zenobia plays left");
        var moved = await admin.PostAsync($"pitch-bookings/{made.Id}/move", MoveBody(Ten, (int)made.Version, reason: "Forgettable wanted a later hour"));
        moved.Expect(200);
        var noted = await RequestsAsync("erasure");

        var erased = await EraseAsync(admin, made.Id, Erase("Zenobia called from +44 7700 900567 and wrote z.f@example.com to be removed"));

        erased.Expect(200);
        Assert.Equal((JsonValueKind.Null, JsonValueKind.Null), (erased.At("customer").ValueKind, erased.At("note").ValueKind));
        Assert.All(erased.At("history").EnumerateArray(), step => Assert.Equal(JsonValueKind.Null, step.At("reason").ValueKind));
        foreach (var kept in new[] { "status", "startsAt", "endsAt", "totalMinor", "paid", "pricing", "payment", "refundableMinor", "code" })
        {
            Assert.Equal(moved.At(kept).GetRawText(), erased.At(kept).GetRawText());
        }

        foreach (var trace in new[] { "Zenobia", "Forgettable", "7700900567", "7700 900567", "z.f@" })
        {
            Assert.Empty(await App.FindTextAsync(trace));
        }

        Assert.Equal((0, 0, 0), (await FoundAsync(admin, pitch, "Zenobia"), await FoundAsync(admin, pitch, "+447700900567"), await FoundAsync(admin, pitch, "0567")));
        Assert.Equal(1, await FoundAsync(admin, pitch, made.Code));
        (await admin.PostAsync($"pitch-bookings/{made.Id}/reveal-phone")).ExpectProblem(404, "not_found");
        Assert.Equal("taken", await SlotStatusAsync(App.Visitor(), pitch, Ten));
        var entry = Assert.Single(await AuditAsync(made.Id, "pitchBooking.eraseContact"));
        Assert.Equal((admin.UserId, made.Code, "… called from … and wrote … to be removed"), (entry.ActorId, entry.SubjectCode, entry.Summary));

        // Again: the same answer, and no second entry for something that did not happen.
        var again = await EraseAsync(admin, made.Id);
        again.Expect(200);
        Assert.Equal(erased.Body, again.Body);
        Assert.Single(await AuditAsync(made.Id, "pitchBooking.eraseContact"));
        Assert.Equal(noted + 1, await RequestsAsync("erasure"));
    }

    [Fact]
    public async Task Erasing_a_contact_is_for_admins_who_mean_it()
    {
        var (admin, desk) = (await App.StaffAsync(StaffRoles.Admin), await App.StaffAsync(StaffRoles.Staff));
        var booking = await WalkInAsync(desk, await PitchAsync(), Ten);

        (await EraseAsync(desk, booking.Id)).ExpectProblem(403, "forbidden");
        (await EraseAsync(admin, booking.Id, new { confirm = "erase", reason = "Asked for it" })).ExpectInvalid("confirm", "invalid");
        (await EraseAsync(admin, booking.Id, new { reason = "Asked for it" })).ExpectInvalid("confirm", "required");
        (await EraseAsync(admin, booking.Id, Erase("x"))).ExpectInvalid("reason");
        (await EraseAsync(admin, booking.Id, Erase(new string('r', 201)))).ExpectInvalid("reason");
        (await EraseAsync(admin, Guid.NewGuid())).ExpectProblem(404, "not_found");

        Assert.Equal("Walk In", (await desk.GetAsync($"pitch-bookings/{booking.Id}")).Text("customer.name"));
        Assert.Empty(await AuditAsync(booking.Id, "pitchBooking.eraseContact"));
    }

    [Fact]
    public async Task The_booking_of_an_account_is_erased_with_the_account()
    {
        var (admin, guest) = (await App.StaffAsync(), await App.GuestAsync());
        var booking = await ConfirmAsync(guest, await PitchAsync(), Ten);

        (await EraseAsync(admin, booking.Id)).ExpectProblem(409, "booking_has_account");

        Assert.Equal("Test Player", (await ReadAsync(guest, booking.Id)).Contact!.Name);
        Assert.Empty(await AuditAsync(booking.Id, "pitchBooking.eraseContact"));
    }

    [Fact]
    public async Task Decisions_at_the_same_moment_end_consistently()
    {
        var pitch = await PitchAsync();
        TestClient[] staff = [await App.StaffAsync(), await App.StaffAsync()];
        for (var round = 0; round < 6; round++)
        {
            var (first, second) = (await WalkInAsync(staff[0], pitch, Ten.AddHours(2 * round)), await WalkInAsync(staff[0], pitch, Ten.AddHours((2 * round) + 1)));

            // Two corrections: one is told that the booking has changed, even if both typed the same.
            var corrections = await TestApp.RaceAsync(2, index => CorrectAsync(
                staff[index], first.Id, Contact(first.Version, round % 2 == 0 ? "Same Name" : $"Name {index}")));
            Assert.Equal([200, 409], corrections.Select(answer => answer.Status).Order());
            corrections.Single(answer => answer.Status == 409).ExpectProblem(409, "version_conflict");
            Assert.Single(await AuditAsync(first.Id, "pitchBooking.correctContact"));

            // A correction never brings back somebody who is being erased, and two erasures are one.
            var mixed = await TestApp.RaceAsync(3, index => index == 0
                ? CorrectAsync(staff[0], second.Id, Contact(second.Version))
                : EraseAsync(staff[index - 1], second.Id));
            Assert.True(mixed[0].Status is 200 or 409, mixed[0].Body);
            Assert.All(mixed.Skip(1), answer => answer.Expect(200));
            Assert.Equal(JsonValueKind.Null, (await staff[0].GetAsync($"pitch-bookings/{second.Id}")).At("customer").ValueKind);
            Assert.Single(await AuditAsync(second.Id, "pitchBooking.eraseContact"));
        }
    }
}
