using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Matches;

namespace Maq3ad.Platform.Api.Tests.Matches;

public sealed class StadiumLayoutTests
{
    private static readonly StadiumLayout GrandOasis = TestLayouts.GrandOasis;

    [Fact]
    public void The_oldest_stadium_is_read_completely()
    {
        Assert.Equal("grand-oasis", GrandOasis.Key);
        Assert.Equal(55_668, GrandOasis.SeatCount);
        Assert.Equal(55_668, GrandOasis.SeatsByCategory.Values.Sum());
        Assert.Equal([1, 2, 3, 4], GrandOasis.SeatsByCategory.Keys);
        Assert.Equal(7_512, GrandOasis.SeatsByCategory[1]);
        Assert.Equal(12_000, GrandOasis.SeatsByCategory[4]);
    }

    /// <summary>The files of the other two are what the panel would have stored, so the builder can open and change them.</summary>
    [Theory]
    [InlineData("blue-coral", 27_104)]
    [InlineData("white-sail", 21_384)]
    public void A_shipped_stadium_is_one_the_panel_could_have_made(string key, int seatCount)
    {
        var (document, design) = TestLayouts.Built(key);
        var json = JsonNode.Parse(document)!;
        var draft = JsonSerializer.Deserialize<NewStadiumRequest>(new JsonObject
        {
            ["shape"] = json["shape"]!.DeepClone(),
            ["design"] = JsonNode.Parse(design),
            ["categories"] = new JsonArray([.. Enumerable.Range(1, 4).Select(id => (JsonNode)new JsonObject
            {
                ["id"] = id, ["name"] = new JsonObject { ["ar"] = $"فئة {id}", ["en"] = $"Category {id}" }, ["color"] = "#000000",
            })]),
            ["blocks"] = new JsonArray([.. json["blocks"]!.AsArray().Select(block => (JsonNode)new JsonObject
            {
                ["stand"] = block!["stand"]!.DeepClone(), ["tier"] = block["tier"]!.DeepClone(), ["label"] = block["label"]!.DeepClone(),
                ["category"] = block["category"]!.DeepClone(), ["away"] = block["away"]?.DeepClone(),
                ["rows"] = new JsonArray([.. block["rows"]!.AsArray().Select(row => row![2]!.DeepClone())]),
            })]),
        }, JsonSerializerOptions.Web)!;

        var checks = new InputChecks();
        StadiumRules.Check(checks, draft);
        Assert.False(checks.Failed(out _));
        Assert.Equal(Encoding.UTF8.GetString(StadiumDocument.Create(key, draft).Document.Span), Encoding.UTF8.GetString(document));
        var layout = StadiumLayout.Parse(document);
        Assert.Equal((seatCount, seatCount), (layout.SeatCount, layout.SellableSeats));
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
    public void Closed_blocks_have_seats_but_belong_to_no_category()
    {
        var layout = StadiumLayout.Parse(Encoding.UTF8.GetBytes(TwoBlocks("\"format\":2,", 0)));

        Assert.Equal((10, 6), (layout.SeatCount, layout.SellableSeats));
        Assert.Equal([1], layout.SeatsByCategory.Keys);
        Assert.Equal((1, StadiumLayout.Closed), (layout.CategoryOf(5), layout.CategoryOf(6)));
        Assert.Equal(new SeatPlace(6, "102", 1, 1, StadiumLayout.Closed), layout.Locate(6));
        Assert.Equal(55_668, GrandOasis.SellableSeats);
    }

    [Theory]
    [InlineData("", 0)]
    [InlineData("\"format\":1,", 0)]
    [InlineData("\"format\":2,", -1)]
    [InlineData("\"format\":2,", 256)]
    [InlineData("\"format\":3,", 1)]
    public void A_format_or_category_this_server_does_not_know_is_refused(string format, int category) =>
        Assert.Throws<InvalidDataException>(() => StadiumLayout.Parse(Encoding.UTF8.GetBytes(TwoBlocks(format, category))));

    private static string TwoBlocks(string format, int category) => $$"""
        {{{format}}"key":"k","version":"v","seatCount":10,"blocks":[
          {"index":0,"label":"101","tier":1,"category":1,"seatStart":0,"seatCount":6,"rows":[[1,0,6]]},
          {"index":1,"label":"102","tier":1,"category":{{category}},"seatStart":6,"seatCount":4,"rows":[[1,6,4]]}]}
        """;

    [Fact]
    public void The_document_is_kept_as_it_is()
    {
        using var json = JsonDocument.Parse(GrandOasis.Document);

        Assert.Equal(GrandOasis.Version, json.RootElement.GetProperty("version").GetString());
        Assert.Equal(3, json.RootElement.GetProperty("shape").GetProperty("tiers").GetArrayLength());
    }
}
