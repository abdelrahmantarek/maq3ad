using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Pitches;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Tests.Pitches;

/// <summary>Things that happen at the same moment. Each race is run several times, because one lucky order proves nothing.</summary>
public sealed class PitchRaceTests(TestApp app) : PitchTest(app), IClassFixture<TestApp>
{
    private const int Rounds = 6;

    private static readonly DateTimeOffset Ten = Local("2027-01-20 10:00");

    private async Task<TestClient[]> GuestsAsync(int count)
    {
        var guests = new TestClient[count];
        for (var index = 0; index < count; index++)
        {
            guests[index] = await App.GuestAsync();
        }

        return guests;
    }

    private static string Outcome(ApiResponse response) =>
        response.Status is 200 or 201 or 204 ? "ok" : response.Text("code")!;

    [Fact]
    public async Task One_slot_goes_to_one_of_many_customers()
    {
        var pitch = await PitchAsync();
        var guests = await GuestsAsync(8);
        for (var round = 0; round < Rounds; round++)
        {
            var start = Ten.AddHours(round);
            var answers = await TestApp.RaceAsync(8, index => guests[index].PostAsync("pitch-bookings", HoldBody(pitch, start)));

            Assert.Equal(1, answers.Count(answer => answer.Status == 201));
            Assert.All(answers.Where(answer => answer.Status != 201), answer => answer.ExpectProblem(409, "slot_unavailable"));
        }

        await AssertNoOverlapAsync(pitch);
    }

    [Fact]
    public async Task Overlapping_ranges_never_both_succeed()
    {
        var guests = await GuestsAsync(4);
        for (var round = 0; round < Rounds; round++)
        {
            // 10-12, 11-13, 12-14 and 13-15: at least one gets in, never two that share an hour.
            var pitch = await PitchAsync();
            var answers = await TestApp.RaceAsync(4, index => guests[index].PostAsync("pitch-bookings", HoldBody(pitch, Ten.AddHours(index), 2)));

            var outcomes = answers.Select(Outcome).ToList();
            Assert.Contains("ok", outcomes);
            Assert.All(outcomes, outcome => Assert.Contains(outcome, (string[])["ok", "slot_unavailable"]));
            Assert.All(outcomes.Zip(outcomes.Skip(1)), pair => Assert.False(pair is ("ok", "ok"), string.Join(", ", outcomes)));
            await AssertNoOverlapAsync(pitch);
            await Task.WhenAll(answers.Select((answer, index) =>
                answer.Status == 201 ? CancelAsync(guests[index], answer.Json.GetProperty("id").GetGuid()) : Task.CompletedTask));
        }
    }

    [Fact]
    public async Task Staff_and_a_customer_want_the_same_hour()
    {
        var pitch = await PitchAsync();
        var (staff, guest) = (await App.StaffAsync(), await App.GuestAsync());
        for (var round = 0; round < Rounds; round++)
        {
            var start = Ten.AddHours(round);
            var answers = await TestApp.RaceAsync(2, index => index == 0
                ? staff.PostAsync("pitch-bookings", ManualBody(pitch, start))
                : guest.PostAsync("pitch-bookings", HoldBody(pitch, start)));

            Assert.Equal(["ok", "slot_unavailable"], answers.Select(Outcome).Order());
        }

        await AssertNoOverlapAsync(pitch);
    }

    [Fact]
    public async Task A_booking_is_moved_to_an_hour_that_is_booked_at_that_moment()
    {
        var pitch = await PitchAsync();
        var (staff, owner, rival) = (await App.StaffAsync(), await App.GuestAsync(), await App.GuestAsync());
        for (var round = 0; round < Rounds; round++)
        {
            var (from, to) = (Local("2027-01-21 08:00").AddDays(round), Local("2027-01-21 10:00").AddDays(round));
            var booking = await ConfirmAsync(owner, pitch, from);
            var answers = await TestApp.RaceAsync(2, index => index == 0
                ? staff.PostAsync($"pitch-bookings/{booking.Id}/move", MoveBody(to, booking.Version))
                : rival.PostAsync("pitch-bookings", HoldBody(pitch, to)));

            Assert.Equal(["ok", "slot_unavailable"], answers.Select(Outcome).Order());
            Assert.Equal(answers[0].Status == 200 ? to : from, (await ReadAsync(owner, booking.Id)).StartsAt);
        }

        await AssertNoOverlapAsync(pitch);
    }

    [Fact]
    public async Task Two_bookings_that_swap_pitches_do_not_block_each_other_forever()
    {
        var (left, right) = (await PitchAsync(), await PitchAsync());
        var (staff, guest) = (await App.StaffAsync(), await App.GuestAsync());
        for (var round = 0; round < Rounds; round++)
        {
            var day = Local("2027-01-21 08:00").AddDays(round);
            var first = await ConfirmAsync(guest, left, day);
            var second = await ConfirmAsync(guest, right, day.AddHours(1));

            var answers = await TestApp.RaceAsync(2, index => index == 0
                ? staff.PostAsync($"pitch-bookings/{first.Id}/move", MoveBody(day, first.Version, right))
                : staff.PostAsync($"pitch-bookings/{second.Id}/move", MoveBody(day.AddHours(1), second.Version, left)));

            Assert.All(answers, answer => answer.Expect(200));
        }
    }

    [Fact]
    public async Task A_block_and_a_booking_at_the_same_moment()
    {
        var pitch = await PitchAsync();
        var (staff, guest) = (await App.StaffAsync(), await App.GuestAsync());
        for (var round = 0; round < Rounds; round++)
        {
            var start = Ten.AddHours(2 * round);
            var answers = await TestApp.RaceAsync(2, index => index == 0
                ? staff.PostAsync("pitch-blocks", BlockBody(pitch, start, start.AddMinutes(90)))
                : guest.PostAsync("pitch-bookings", HoldBody(pitch, start.AddHours(1))));

            Assert.Equal(["ok", "slot_unavailable"], answers.Select(Outcome).Order());
        }

        await AssertNoOverlapAsync(pitch);
    }

    [Fact]
    public async Task A_double_click_makes_one_booking()
    {
        var pitch = await PitchAsync();
        var guest = await App.GuestAsync();
        var body = HoldBody(pitch, Ten);

        var answers = await TestApp.RaceAsync(5, _ => guest.PostAsync("pitch-bookings", body));

        Assert.Single(answers.Select(answer => answer.Read<PitchBookingView>(201).Id).Distinct());
        Assert.Equal(1, await App.DbAsync(db => db.PitchBookings.CountAsync(row => row.CustomerId == guest.UserId)));
    }

    [Fact]
    public async Task The_limit_on_unpaid_bookings_holds_against_parallel_requests()
    {
        var pitches = new List<Guid>();
        for (var index = 0; index < 5; index++)
        {
            pitches.Add(await PitchAsync());
        }

        var guest = await App.GuestAsync();
        var answers = await TestApp.RaceAsync(5, index => guest.PostAsync("pitch-bookings", HoldBody(pitches[index], Ten)));

        Assert.Equal(["ok", "ok", "too_many_holds", "too_many_holds", "too_many_holds"], answers.Select(Outcome).Order());
    }

    [Fact]
    public async Task Paying_and_cancelling_at_the_same_moment_end_consistently()
    {
        var pitch = await PitchAsync();
        var guest = await App.GuestAsync();
        for (var round = 0; round < Rounds; round++)
        {
            var pending = await CheckoutAsync(guest, (await HoldAsync(guest, pitch, Ten.AddHours(round))).Id);
            var answers = await TestApp.RaceAsync(2, index => index == 0 ? PayAsync(guest, pending) : CancelAsync(guest, pending.Id));

            answers[1].Expect(200);
            var after = await ReadAsync(guest, pending.Id);
            Assert.Equal("cancelled", after.Status);
            // Paid first: the money went back. Cancelled first: nothing was ever taken.
            Assert.Equal(answers[0].Status == 200 ? ("refunded", OffPeakTotalOf(pending)) : ("cancelled", null), (after.Payment!.Status, after.RefundedMinor));
        }

        static long? OffPeakTotalOf(PitchBookingView booking) => booking.Pricing.TotalMinor;
    }

    [Fact]
    public async Task Paying_at_the_last_second_while_the_worker_runs()
    {
        var pitch = await PitchAsync();
        var guest = await App.GuestAsync();
        for (var round = 0; round < Rounds; round++)
        {
            var pending = await CheckoutAsync(guest, (await HoldAsync(guest, pitch, Local("2027-01-21 08:00").AddHours(round))).Id);
            App.Clock.SetUtcNow(pending.PaymentDueAt!.Value.AddMilliseconds(-15));

            var answers = await TestApp.RaceAsync(4, async index =>
            {
                if (index == 0)
                {
                    return Outcome(await PayAsync(guest, pending));
                }

                await Task.Delay(8 * index);
                await App.ExpireAsync();
                return "";
            });

            await App.ExpireAsync();
            App.Clock.SetUtcNow(pending.PaymentDueAt.Value.AddSeconds(1));
            var after = await ReadAsync(guest, pending.Id);
            Assert.Equal(answers[0] == "ok" ? ("confirmed", "succeeded") : ("expired", "cancelled"), (after.Status, await PaymentStatusAsync(pending.Id)));
            Assert.Contains(answers[0], (string[])["ok", "payment_expired"]);
        }

        async Task<string> PaymentStatusAsync(Guid booking)
        {
            await App.ExpireAsync();
            return await App.DbAsync(db => db.Payments.Where(row => row.SubjectId == booking).Select(row => row.Status).SingleAsync());
        }
    }

    [Fact]
    public async Task Two_members_of_staff_change_the_same_booking()
    {
        var pitch = await PitchAsync();
        var guest = await App.GuestAsync();
        TestClient[] staff = [await App.StaffAsync(), await App.StaffAsync()];
        var booking = await ConfirmAsync(guest, pitch, Ten);

        var answers = await TestApp.RaceAsync(2, index => staff[index].PostAsync(
            $"pitch-bookings/{booking.Id}/move", MoveBody(Ten.AddHours(2 + index), booking.Version)));

        Assert.Equal(["ok", "version_conflict"], answers.Select(Outcome).Order());
    }

    [Fact]
    public async Task Two_members_of_staff_decide_on_the_same_attendance()
    {
        var pitch = await PitchAsync();
        var guest = await App.GuestAsync();
        var bookings = new List<PitchBookingView>();
        for (var round = 0; round < Rounds; round++)
        {
            bookings.Add(await ConfirmAsync(guest, pitch, Ten.AddHours(round)));
        }

        App.Clock.SetUtcNow(bookings[^1].EndsAt.AddMinutes(1));
        TestClient[] staff = [await App.StaffAsync(), await App.StaffAsync()];
        foreach (var (round, booking) in bookings.Index())
        {
            if (round == Rounds / 2)
            {
                // From here on the clock has completed them first.
                await App.ExpireAsync();
            }

            var version = (await staff[0].GetAsync($"pitch-bookings/{booking.Id}")).Number("version");
            var answers = await TestApp.RaceAsync(2, index => staff[index].PostAsync(
                $"pitch-bookings/{booking.Id}/{(index == 0 ? "complete" : "no-show")}", new { version }));

            Assert.Equal(["ok", "version_conflict"], answers.Select(Outcome).Order());
            Assert.Equal(answers[0].Status == 200 ? "completed" : "noShow", (await ReadAsync(guest, booking.Id)).Status);
            Assert.Equal(1, await App.DbAsync(db => db.PitchBookingHistory.CountAsync(
                row => row.BookingId == booking.Id && row.Actor == "staff")));
        }
    }

    [Fact]
    public async Task A_no_show_is_recorded_while_the_worker_completes_the_booking()
    {
        var pitch = await PitchAsync();
        var guest = await App.GuestAsync();
        for (var round = 0; round < Rounds; round++)
        {
            var booking = await ConfirmAsync(guest, pitch, Ten.AddHours(2 * round));
            App.Clock.SetUtcNow(booking.EndsAt.AddSeconds(1));
            var staff = await App.StaffAsync();

            var answers = await TestApp.RaceAsync(2, async index =>
            {
                if (index == 0)
                {
                    return Outcome(await staff.PostAsync($"pitch-bookings/{booking.Id}/no-show", new { version = booking.Version }));
                }

                await App.ExpireAsync();
                return "";
            });

            Assert.Contains(answers[0], (string[])["ok", "version_conflict"]);
            await App.ExpireAsync();
            Assert.Equal(answers[0] == "ok" ? "noShow" : "completed", (await ReadAsync(guest, booking.Id)).Status);
        }
    }

    [Fact]
    public async Task The_database_itself_refuses_an_overlap()
    {
        var pitch = await PitchAsync();
        await HoldAsync(await App.GuestAsync(), pitch, Ten);

        async Task TakeAsync(DateTimeOffset start, DateTimeOffset end) => await App.DbAsync(async db =>
        {
            var block = new PitchBlock
            {
                Id = Guid.NewGuid(), PitchId = pitch, StartsAt = start, EndsAt = end, Reason = "Direct", CreatedByName = "Test", CreatedAt = App.Now,
            };
            db.AddRange(block, new PitchOccupancy { Id = Guid.NewGuid(), PitchId = pitch, StartsAt = start, EndsAt = end, BlockId = block.Id });
            await db.SaveChangesAsync();
        });

        var refused = await Assert.ThrowsAsync<DbUpdateException>(() => TakeAsync(Ten.AddMinutes(59), Ten.AddMinutes(90)));
        Assert.True(refused.IsExclusionViolation(PitchOccupancy.NoOverlap));
        await TakeAsync(Ten.AddHours(-1), Ten);
        await TakeAsync(Ten.AddHours(1), Ten.AddHours(2));
    }
}
