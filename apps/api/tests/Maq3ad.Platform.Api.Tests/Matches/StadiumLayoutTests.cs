using System.Text;
using System.Text.Json;
using Maq3ad.Platform.Api.Matches;

namespace Maq3ad.Platform.Api.Tests.Matches;

public sealed class StadiumLayoutTests
{
    private static readonly StadiumLayout GrandOasis = TestLayouts.GrandOasis;

    [Fact]
    public void The_demo_stadium_is_read_completely()
    {
        Assert.Equal("grand-oasis", GrandOasis.Key);
        Assert.Equal(55_668, GrandOasis.SeatCount);
        Assert.Equal(55_668, GrandOasis.SeatsByCategory.Values.Sum());
        Assert.Equal([1, 2, 3, 4], GrandOasis.SeatsByCategory.Keys);
        Assert.Equal(7_512, GrandOasis.SeatsByCategory[1]);
        Assert.Equal(12_000, GrandOasis.SeatsByCategory[4]);
    }

    [Theory]
    [InlineData(0, "101", 1, 1, 3)]
    [InlineData(24, "101", 1, 25, 3)]
    [InlineData(25, "101", 2, 1, 3)]
    [InlineData(625, "101", 22, 32, 3)]
    [InlineData(626, "102", 1, 1, 3)]
    [InlineData(2504, "105", 1, 1, 1)]
    [InlineData(55_667, "332", 20, 41, 4)]
    public void A_seat_number_leads_to_what_is_printed_on_the_ticket(int seat, string block, int row, int number, int category)
    {
        Assert.Equal(new SeatPlace(seat, block, row, number, category), GrandOasis.Locate(seat));
        Assert.Equal(category, GrandOasis.CategoryOf(seat));
    }

    [Fact]
    public void Every_seat_has_its_own_place()
    {
        var places = Enumerable.Range(0, GrandOasis.SeatCount)
            .Select(GrandOasis.Locate)
            .Select(place => (place.Block, place.Row, place.Number))
            .ToHashSet();

        Assert.Equal(GrandOasis.SeatCount, places.Count);
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(55_668)]
    public void A_seat_outside_the_stadium_does_not_exist(int seat)
    {
        Assert.False(GrandOasis.Contains(seat));
        Assert.Throws<ArgumentOutOfRangeException>(() => GrandOasis.Locate(seat));
    }

    [Theory]
    [InlineData("""[[1,0,3],[2,4,3]]""", 7)]
    [InlineData("""[[1,0,3],[2,2,3]]""", 5)]
    [InlineData("""[[1,0,3]]""", 4)]
    public void A_layout_with_gaps_or_overlaps_is_refused(string rows, int seatCount)
    {
        var document = $$"""
            {"key":"k","version":"v","seatCount":{{seatCount}},
             "blocks":[{"index":0,"label":"1","tier":1,"category":1,"seatStart":0,"seatCount":{{seatCount}},"rows":{{rows}}}]}
            """;

        Assert.Throws<InvalidDataException>(() => StadiumLayout.Parse(Encoding.UTF8.GetBytes(document)));
    }

    [Fact]
    public void The_document_is_kept_as_it_is()
    {
        using var json = JsonDocument.Parse(GrandOasis.Document);

        Assert.Equal(GrandOasis.Version, json.RootElement.GetProperty("version").GetString());
        Assert.Equal(3, json.RootElement.GetProperty("shape").GetProperty("tiers").GetArrayLength());
    }
}
