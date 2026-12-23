using Maq3ad.Platform.Api.Matches;

namespace Maq3ad.Platform.Api.Tests.Matches;

public sealed class SeatBitmapTests
{
    [Fact]
    public void Seats_are_packed_least_significant_bit_first()
    {
        var seats = new SeatBitmap(20) { [0] = true, [9] = true, [19] = true };

        var bytes = Convert.FromBase64String(seats.ToBase64());

        Assert.Equal([0b0000_0001, 0b0000_0010, 0b0000_1000], bytes);
        Assert.Equal(3, seats.Count);
    }

    [Fact]
    public void Every_seat_of_the_demo_stadium_fits_in_seven_kilobytes()
    {
        var bytes = Convert.FromBase64String(new SeatBitmap(55_668).ToBase64());

        Assert.Equal(6_959, bytes.Length);
    }

    [Fact]
    public void A_copy_is_independent()
    {
        var original = new SeatBitmap(8) { [3] = true };
        var copy = original.Copy();
        copy[3] = false;
        copy[4] = true;

        Assert.True(original[3]);
        Assert.False(original[4]);
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(20)]
    public void Seats_outside_the_map_are_a_bug(int seat) =>
        Assert.Throws<ArgumentOutOfRangeException>(() => new SeatBitmap(20)[seat]);
}
