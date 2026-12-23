using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Tests.Harness;
using Maq3ad.Platform.Api.Ticketing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Ticketing;

/// <summary>Tickets at the gate.</summary>
public sealed class GateTests(TicketingApp app) : IClassFixture<TicketingApp>
{
    [Fact]
    public async Task A_ticket_admits_once_by_qr_code_or_by_reference()
    {
        var match = await app.MatchAsync(kickoffIn: TimeSpan.FromHours(2));
        var gate = await app.StaffAsync(StaffRoles.Staff);
        var order = await app.BuyAsync(await app.GuestAsync(), match, 0, 1);
        var (first, second) = (order.Tickets[0], order.Tickets[1]);

        var admitted = await ScanAsync(gate, Token(first.Id), match);
        var repeated = await ScanAsync(gate, first.Code, match);
        var typed = await ScanAsync(gate, second.Code.Replace("-", " ").ToLowerInvariant(), match);

        Assert.Equal("admitted", admitted.Result);
        Assert.Equal((first.Code, "101", 1, 1, "Category 3"),
            (admitted.Ticket!.Code, admitted.Ticket.Block, admitted.Ticket.Row, admitted.Ticket.Number, admitted.Ticket.Category.En));
        Assert.Equal(("alreadyUsed", admitted.UsedAt), (repeated.Result, repeated.UsedAt));
        Assert.Equal("admitted", typed.Result);
        var stats = (await gate.GetAsync($"check-in/stats?matchId={match}")).Read<CheckInStats>();
        Assert.Equal(new CheckInStats(2, 2), stats);
        var audited = await app.DbAsync(db => db.AuditEntries.Where(entry => entry.ActorId == gate.UserId).Select(entry => entry.Action).ToListAsync());
        Assert.Equal(["ticket.checkIn", "ticket.checkIn"], audited);
    }

    [Fact]
    public async Task Of_two_scans_at_once_one_admits()
    {
        var match = await app.MatchAsync(kickoffIn: TimeSpan.FromHours(2));
        var order = await app.BuyAsync(await app.GuestAsync(), match, 1);
        TestClient[] gates = [await app.StaffAsync(), await app.StaffAsync()];

        var results = await TestApp.RaceAsync(6, index => ScanAsync(gates[index % 2], order.Tickets[0].Code, match));

        Assert.Single(results, result => result.Result == "admitted");
        Assert.Equal(5, results.Count(result => result.Result == "alreadyUsed"));
    }

    [Fact]
    public async Task Every_other_ticket_is_turned_away_with_the_reason()
    {
        var gate = await app.StaffAsync();
        var guest = await app.GuestAsync();
        var (tonight, tomorrow) = (await app.MatchAsync(kickoffIn: TimeSpan.FromHours(2)), await app.MatchAsync(kickoffIn: TimeSpan.FromHours(72)));
        var valid = await app.BuyAsync(guest, tonight, 1);
        var other = await app.BuyAsync(guest, tomorrow, 1);
        var cancelled = await app.BuyAsync(guest, tomorrow, 2);
        (await app.CancelAsync(guest, cancelled.Id)).Expect(200);

        Assert.Equal("wrongMatch", (await ScanAsync(gate, other.Tickets[0].Code, tonight)).Result);
        Assert.Equal("notYetOpen", (await ScanAsync(gate, other.Tickets[0].Code, tomorrow)).Result);
        Assert.Equal("cancelled", (await ScanAsync(gate, Token(cancelled.Tickets[0].Id), tomorrow)).Result);
        foreach (var forged in new[] { Token(Guid.NewGuid()), Token(valid.Tickets[0].Id)[..^2] + "AA", "TK-0000-0000", "hello" })
        {
            var refused = await ScanAsync(gate, forged, tonight);
            Assert.Equal(("invalid", null), (refused.Result, refused.Ticket));
        }

        Assert.Equal("valid", (await app.FindAsync(guest, valid.Id)).Tickets[0].Status);
        app.Clock.Advance(TimeSpan.FromHours(4.1));
        Assert.Equal("invalid", (await ScanAsync(gate, valid.Tickets[0].Code, tonight)).Result);
    }

    /// <summary>AT-3: the gate learns the seat and whether to open, never who it is.</summary>
    [Fact]
    public async Task AT3_the_gate_sees_no_person()
    {
        var match = await app.MatchAsync(kickoffIn: TimeSpan.FromHours(2));
        var order = await app.BuyAsync(await app.GuestAsync(), match, 1);

        var answer = await (await app.StaffAsync(StaffRoles.Staff)).PostAsync("check-in", new { code = order.Tickets[0].Code, matchId = match });

        answer.Expect(200);
        Assert.DoesNotContain("Mona", answer.Body);
        Assert.DoesNotContain("1001234567", answer.Body);
        Assert.DoesNotContain("customer", answer.Body, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task A_used_ticket_ends_cancelling_and_accepts_the_new_date()
    {
        var match = await app.MatchAsync(kickoffIn: TimeSpan.FromHours(30));
        var guest = await app.GuestAsync();
        var admin = await app.StaffAsync();
        var order = await app.BuyAsync(guest, match, 1);
        (await admin.PatchAsync($"matches/{match}", new { kickoffAt = app.Now.AddHours(26), version = 1, reason = "Television" })).Expect(200);
        app.Clock.Advance(TimeSpan.FromHours(24));

        Assert.Equal("admitted", (await ScanAsync(await app.StaffAsync(), order.Tickets[0].Code, match)).Result);

        var after = await app.FindAsync(guest, order.Id);
        Assert.Equal((false, false, "used"), (after.ChangeNotice!.NeedsAnswer, after.CanCancel, after.Tickets[0].Status));
        (await app.CancelAsync(guest, order.Id)).ExpectProblem(409, "order_not_cancellable");
    }

    [Fact]
    public async Task What_a_scan_must_contain()
    {
        var gate = await app.StaffAsync();

        (await gate.PostAsync("check-in", new { })).ExpectInvalid("code");
        (await gate.GetAsync("check-in/stats")).ExpectInvalid("matchId", "required");
        (await gate.GetAsync($"check-in/stats?matchId={Guid.NewGuid()}")).ExpectProblem(404, "not_found");
        (await app.Visitor("api/panel/v1").PostAsync("check-in", new { code = "x" })).ExpectProblem(401, "unauthenticated");
    }

    private string Token(Guid ticketId) => app.Services.GetRequiredService<TicketTokens>().Create(ticketId);

    private static async Task<CheckInOutcome> ScanAsync(TestClient gate, string code, Guid? matchId) =>
        (await gate.PostAsync("check-in", new { code, matchId })).Read<CheckInOutcome>();
}
