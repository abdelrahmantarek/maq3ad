using Maq3ad.Platform.Api.Panel;

namespace Maq3ad.Platform.Api.Tests.Panel;

/// <summary>AC-5: how long each kind of personal data stays.</summary>
public sealed class RetentionRulesTests
{
    private static readonly DateTimeOffset Now = new(2027, 3, 31, 1, 0, 0, TimeSpan.Zero);
    private static readonly RetentionOptions Options = new();
    private static readonly RetentionCutoffs Demo = RetentionRules.CutoffsAt(Now, Options, demo: true);
    private static readonly RetentionCutoffs Live = RetentionRules.CutoffsAt(Now, Options, demo: false);

    [Fact]
    public void Default_periods_are_the_agreed_ones()
    {
        Assert.Equal(Now.AddHours(-24), Demo.UnpaidContact);
        Assert.Equal(Now.AddDays(-30), Demo.FinishedContact);
        Assert.Equal(Now.AddDays(-30), Demo.IdleGuest);
        Assert.Equal(Now.AddDays(-90), Demo.InactiveMember);
        Assert.Equal(new DateTimeOffset(2026, 3, 31, 1, 0, 0, TimeSpan.Zero), Demo.Audit);
        Assert.Null(Options.Problem());
    }

    [Theory]
    [InlineData(31, 0, true)]
    [InlineData(29, 0, false)]
    [InlineData(31, 1, false)]
    [InlineData(91, 1, true)]
    public void Guests_without_bookings_go_sooner_than_guests_with_old_ones(int idleDays, int bookings, bool due)
    {
        var guest = new AccountActivity(IsGuest: true, Now.AddDays(-idleDays), bookings, HasUpcoming: false);

        Assert.Equal(due, RetentionRules.IsAccountDue(guest, Demo));
        Assert.Equal(due, RetentionRules.IsAccountDue(guest, Live));
    }

    [Theory]
    [InlineData(89, false)]
    [InlineData(91, true)]
    public void Members_go_only_in_demo_mode(int idleDays, bool dueInDemo)
    {
        var member = new AccountActivity(IsGuest: false, Now.AddDays(-idleDays), Bookings: 0, HasUpcoming: false);

        Assert.Equal(dueInDemo, RetentionRules.IsAccountDue(member, Demo));
        Assert.False(RetentionRules.IsAccountDue(member, Live));
    }

    [Fact]
    public void Nobody_with_something_ahead_is_erased()
    {
        var guest = new AccountActivity(IsGuest: true, Now.AddDays(-400), Bookings: 1, HasUpcoming: true);

        Assert.False(RetentionRules.IsAccountDue(guest, Demo));
        Assert.False(RetentionRules.IsAccountDue(guest with { IsGuest = false }, Demo));
    }

    [Fact]
    public void The_exact_cutoff_is_not_due_yet()
    {
        var guest = new AccountActivity(IsGuest: true, Demo.IdleGuest, Bookings: 0, HasUpcoming: false);

        Assert.False(RetentionRules.IsAccountDue(guest, Demo));
    }

    [Theory]
    [InlineData("2027-03-31T00:59:00Z", "2027-03-31T01:00:00Z")]
    [InlineData("2027-03-31T01:00:00Z", "2027-04-01T01:00:00Z")]
    [InlineData("2027-03-31T23:30:00Z", "2027-04-01T01:00:00Z")]
    public void The_daily_run_is_always_ahead(string now, string next) =>
        Assert.Equal(DateTimeOffset.Parse(next), RetentionRules.NextRunAfter(DateTimeOffset.Parse(now), hour: 1));

    [Fact]
    public void Periods_that_would_erase_live_data_are_refused()
    {
        Assert.Contains("UnpaidContactHours", new RetentionOptions { UnpaidContactHours = 0 }.Problem());
        Assert.Contains("AuditMonths", new RetentionOptions { AuditMonths = -1 }.Problem());
        Assert.Contains("RunAtHour", new RetentionOptions { RunAtHour = 24 }.Problem());
    }
}
