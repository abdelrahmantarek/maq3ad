using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Matches;

namespace Maq3ad.Platform.Api.Tests.Matches;

public sealed class MatchesRulesTests
{
    private static readonly DateTimeOffset Kickoff = new(2027, 1, 22, 18, 0, 0, TimeSpan.Zero);
    private static readonly MatchTimeline Match = new(
        Kickoff, Kickoff.AddDays(-30), Kickoff.AddHours(-1), SalesPaused: false, Cancelled: false);

    [Theory]
    [InlineData(-31 * 24 * 60, "scheduled")]
    [InlineData(-30 * 24 * 60, "onSale")]
    [InlineData(-61, "onSale")]
    [InlineData(-60, "closed")]
    [InlineData(0, "closed")]
    [InlineData(119, "closed")]
    [InlineData(120, "finished")]
    public void The_sales_status_follows_the_clock(int minutesFromKickoff, string expected) =>
        Assert.Equal(expected, MatchesRules.SalesStatus(Match, seatsLeft: 10, Kickoff.AddMinutes(minutesFromKickoff)));

    [Fact]
    public void Sold_out_only_describes_a_match_on_sale()
    {
        Assert.Equal("soldOut", MatchesRules.SalesStatus(Match, 0, Kickoff.AddDays(-3)));
        Assert.Equal("scheduled", MatchesRules.SalesStatus(Match, 0, Kickoff.AddDays(-40)));
        Assert.Equal("finished", MatchesRules.SalesStatus(Match, 0, Kickoff.AddDays(1)));
    }

    [Fact]
    public void Pausing_closes_sales_and_cancelling_outranks_everything()
    {
        Assert.Equal("closed", MatchesRules.SalesStatus(Match with { SalesPaused = true }, 10, Kickoff.AddDays(-3)));
        Assert.Equal("finished", MatchesRules.SalesStatus(Match with { SalesPaused = true }, 10, Kickoff.AddDays(3)));
        Assert.Equal("cancelled", MatchesRules.SalesStatus(Match with { Cancelled = true }, 10, Kickoff.AddDays(3)));
    }

    [Theory]
    [InlineData(120_000, 5, 6_000)]
    [InlineData(45_000, 5, 2_250)]
    [InlineData(10, 5, 1)]        // 0.5 rounds up, as the clients did
    [InlineData(9, 5, 0)]
    [InlineData(33_333, 2.5, 833)]
    [InlineData(99_999, 0, 0)]
    public void The_fee_is_rounded_per_seat(long price, double rate, long fee) =>
        Assert.Equal(fee, Money.Fee(price, (decimal)rate));

    [Theory]
    [InlineData(0, false)]
    [InlineData(-1, false)]
    [InlineData(1, true)]
    [InlineData(10_000_000, true)]
    [InlineData(10_000_001, false)]
    public void Prices_are_positive_and_bounded(long price, bool valid) =>
        Assert.Equal(valid, MatchesRules.IsValidPrice(price));

    [Fact]
    public void A_sales_window_opens_before_it_closes_and_ends_with_the_match()
    {
        Assert.True(MatchesRules.IsValidWindow(Kickoff, Kickoff.AddDays(-1), Kickoff));
        Assert.False(MatchesRules.IsValidWindow(Kickoff, Kickoff, Kickoff));
        Assert.False(MatchesRules.IsValidWindow(Kickoff, Kickoff.AddDays(-1), Kickoff.AddMinutes(121)));
    }
}
