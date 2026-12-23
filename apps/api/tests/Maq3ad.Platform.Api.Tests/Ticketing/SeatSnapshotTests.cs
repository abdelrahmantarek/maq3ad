using Maq3ad.Platform.Api.Ticketing;
using Maq3ad.Platform.Api.Tests.Matches;

namespace Maq3ad.Platform.Api.Tests.Ticketing;

public sealed class SeatSnapshotTests
{
    private static readonly DateTimeOffset Now = new(2027, 1, 10, 12, 0, 0, TimeSpan.Zero);
    private static readonly Guid Me = Guid.NewGuid();
    private static readonly Guid Other = Guid.NewGuid();

    private static SeatSnapshot Snapshot(params int[] offered) => new(
        TestLayouts.Small,
        revision: 7,
        offered.Length == 0 ? new HashSet<int> { 1, 2 } : offered.ToHashSet(),
        soldSeats: [0, 1, 12],
        temporaryClaims:
        [
            new TemporaryClaim(2, Me, Ordered: false, Now.AddMinutes(5)),
            new TemporaryClaim(3, Me, Ordered: false, Now.AddMinutes(5)),
            new TemporaryClaim(4, Other, Ordered: false, Now.AddMinutes(2)),
            new TemporaryClaim(13, Me, Ordered: true, Now.AddMinutes(3)),
        ],
        ownedSeats: [new OwnedSeat(1, Me), new OwnedSeat(12, Other)]);

    private static int[] Seats(Maq3ad.Platform.Api.Matches.SeatBitmap map) =>
        [.. Enumerable.Range(0, map.SeatCount).Where(seat => map[seat])];

    [Fact]
    public void My_own_hold_stays_open_to_me_and_closed_to_everyone_else()
    {
        Assert.Equal([0, 1, 4, 12, 13], Seats(Snapshot().Taken(Now, Me)));
        Assert.Equal([0, 1, 2, 3, 12, 13], Seats(Snapshot().Taken(Now, Other)));
        Assert.Equal([0, 1, 2, 3, 4, 12, 13], Seats(Snapshot().Taken(Now, readerId: null)));
    }

    [Fact]
    public void Claims_free_their_seats_at_their_deadline_without_a_cleanup()
    {
        var snapshot = Snapshot();

        Assert.Equal(0, snapshot.ExpiredClaims(Now));
        Assert.Equal(13, snapshot.SeatsLeft(Now));
        Assert.Equal(1, snapshot.ExpiredClaims(Now.AddMinutes(2)));
        Assert.Equal(14, snapshot.SeatsLeft(Now.AddMinutes(2)));
        Assert.Equal(17, snapshot.SeatsLeft(Now.AddMinutes(5)));
        Assert.Equal([0, 1, 12], Seats(snapshot.Taken(Now.AddMinutes(5), readerId: null)));
    }

    [Fact]
    public void Seats_left_are_counted_per_category()
    {
        var left = Snapshot().SeatsLeftByCategory(Now);

        Assert.Equal(5, left[1]);
        Assert.Equal(8, left[2]);
    }

    [Fact]
    public void Seats_without_a_price_are_not_on_sale()
    {
        var snapshot = Snapshot(offered: 1);

        Assert.Equal(5, snapshot.SeatsLeft(Now));
        Assert.Equal(0, snapshot.SeatsLeftByCategory(Now)[2]);
        Assert.All(Enumerable.Range(10, 10), seat => Assert.True(snapshot.Taken(Now, Me)[seat]));
    }

    [Fact]
    public void My_seats_are_the_held_ones_and_the_ordered_ones()
    {
        var (held, expiresAt) = Snapshot().HeldBy(Me, Now);

        Assert.Equal([2, 3], held);
        Assert.Equal(Now.AddMinutes(5), expiresAt);
        Assert.Equal([1, 13], Snapshot().BookedBy(Me, Now));
        Assert.Equal([1], Snapshot().BookedBy(Me, Now.AddMinutes(3)));
        Assert.Empty(Snapshot().HeldBy(Me, Now.AddMinutes(5)).Seats);
    }
}
