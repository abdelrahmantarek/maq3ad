using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Ticketing;

namespace Maq3ad.Platform.Api.Tests.Ticketing;

public sealed class TicketingRulesTests
{
    private static readonly DateTimeOffset Kickoff = new(2027, 1, 22, 18, 0, 0, TimeSpan.Zero);
    private static readonly DateTimeOffset Deadline = TicketingRules.CancelDeadline(Kickoff, 48);

    [Theory]
    [InlineData(null, "pendingPayment", true)]
    [InlineData(null, "confirmed", false)]
    [InlineData("pendingPayment", "confirmed", true)]
    [InlineData("pendingPayment", "cancelled", true)]
    [InlineData("pendingPayment", "expired", true)]
    [InlineData("confirmed", "cancelled", true)]
    [InlineData("confirmed", "expired", false)]
    [InlineData("confirmed", "pendingPayment", false)]
    [InlineData("cancelled", "confirmed", false)]
    [InlineData("expired", "confirmed", false)]
    [InlineData("expired", "cancelled", false)]
    public void Orders_only_move_forward(string? from, string to, bool allowed) =>
        Assert.Equal(allowed, OrderStatuses.CanMove(from, to));

    [Fact]
    public void A_paid_order_can_be_cancelled_until_its_deadline()
    {
        Assert.Equal(Kickoff.AddDays(-2), Deadline);
        Assert.Equal(CancelDecision.Allowed, Decide(Deadline.AddSeconds(-1)));
        Assert.Equal(CancelDecision.WindowClosed, Decide(Deadline));
    }

    [Fact]
    public void A_change_by_staff_reopens_cancelling_until_it_is_answered()
    {
        Assert.Equal(CancelDecision.Allowed, Decide(Kickoff.AddHours(-1), needsAnswer: true));
        Assert.Equal(CancelDecision.NotCancellable, Decide(Kickoff.AddHours(-1), needsAnswer: true, used: true));
    }

    [Theory]
    [InlineData("confirmed", true, -1, true)]
    [InlineData("pendingPayment", true, -1, true)]
    [InlineData("confirmed", false, -1, false)]
    [InlineData("confirmed", true, 0, false)]
    [InlineData("confirmed", true, 7_200, false)]
    [InlineData("cancelled", true, -1, false)]
    [InlineData("expired", true, -1, false)]
    public void A_new_date_can_be_answered_until_the_match_starts(string status, bool unanswered, int secondsAfterKickoff, bool expected) =>
        Assert.Equal(expected, TicketingRules.AwaitsAnswer(unanswered, status, Kickoff, Kickoff.AddSeconds(secondsAfterKickoff)));

    [Theory]
    [InlineData("pendingPayment", CancelDecision.Allowed)]
    [InlineData("cancelled", CancelDecision.NotCancellable)]
    [InlineData("expired", CancelDecision.NotCancellable)]
    public void Unpaid_orders_can_always_be_dropped_and_ended_ones_never(string status, CancelDecision expected) =>
        Assert.Equal(expected, TicketingRules.CustomerCancel(status, Deadline, false, false, Kickoff));

    [Fact]
    public void Only_a_paid_order_gives_money_back_and_then_all_of_it()
    {
        Assert.Equal(126_000, TicketingRules.Refundable("confirmed", 126_000, CancelDecision.Allowed));
        Assert.Equal(0, TicketingRules.Refundable("confirmed", 126_000, CancelDecision.WindowClosed));
        Assert.Equal(0, TicketingRules.Refundable("pendingPayment", 126_000, CancelDecision.Allowed));
        Assert.Equal(("3150.00 EGP", "0.05 EGP"), (TicketingRules.AmountText(315_000), TicketingRules.AmountText(5)));
    }

    [Fact]
    public void An_unpaid_order_reads_as_expired_from_its_deadline_on()
    {
        Assert.Equal("pendingPayment", TicketingRules.EffectiveStatus("pendingPayment", Kickoff, Kickoff.AddTicks(-1)));
        Assert.Equal("expired", TicketingRules.EffectiveStatus("pendingPayment", Kickoff, Kickoff));
        Assert.Equal("confirmed", TicketingRules.EffectiveStatus("confirmed", null, Kickoff));
    }

    [Fact]
    public void A_basket_keeps_the_deadline_of_its_first_seat()
    {
        var first = TicketingRules.HoldDeadline(null, Kickoff, 10);

        Assert.Equal(Kickoff.AddMinutes(10), first);
        Assert.Equal(first, TicketingRules.HoldDeadline(first, Kickoff.AddMinutes(9), 10));
        Assert.Equal(first.AddMinutes(10), TicketingRules.HoldDeadline(first, first, 10));
    }

    [Theory]
    [InlineData(6, 0, true)]
    [InlineData(7, 0, false)]
    [InlineData(2, 4, true)]
    [InlineData(3, 4, false)]
    public void The_limit_counts_what_is_already_ordered(int wanted, int owned, bool fits) =>
        Assert.Equal(fits, TicketingRules.FitsLimit(wanted, owned, 6));

    private static CancelDecision Decide(DateTimeOffset now, bool needsAnswer = false, bool used = false) =>
        TicketingRules.CustomerCancel("confirmed", Deadline, needsAnswer, used, now);
}

public sealed class OrderNoticesTests
{
    private static readonly DateTimeOffset First = new(2027, 1, 22, 18, 0, 0, TimeSpan.Zero);
    private static readonly DateTimeOffset Now = new(2027, 1, 10, 12, 0, 0, TimeSpan.Zero);

    [Fact]
    public void A_move_is_reported_with_the_date_it_replaces()
    {
        var notice = OrderNotices.Rescheduled(null, First, First.AddDays(1), "Pitch works", Now);

        Assert.Equal(new ChangeNotice("matchRescheduled", "Pitch works", Now, First, true), notice);
    }

    [Fact]
    public void An_unanswered_move_keeps_the_date_the_customer_agreed_to()
    {
        var once = OrderNotices.Rescheduled(null, First, First.AddDays(1), "one", Now);
        var twice = OrderNotices.Rescheduled(once, First.AddDays(1), First.AddDays(2), "two", Now);
        var back = OrderNotices.Rescheduled(twice, First.AddDays(2), First, "back", Now);

        Assert.Equal(First, twice!.PreviousStartsAt);
        Assert.Equal("two", twice.Reason);
        Assert.Null(back);
    }

    [Fact]
    public void After_an_answer_the_accepted_date_is_the_reference()
    {
        var accepted = OrderNotices.Rescheduled(null, First, First.AddDays(1), "one", Now)! with { NeedsAnswer = false };
        var next = OrderNotices.Rescheduled(accepted, First.AddDays(1), First, "two", Now);

        Assert.Equal(First.AddDays(1), next!.PreviousStartsAt);
    }
}
