using Maq3ad.Platform.Api.Pitches;

namespace Maq3ad.Platform.Api.Tests.Pitches;

public sealed class CatalogueSlugTests
{
    [Theory]
    [InlineData("Nakheel Sports Park", "nakheel-sports-park")]
    [InlineData("  Marsa 7 – Night  &  Day ", "marsa-7-night-day")]
    [InlineData("Player's Café", "players-cafe")]
    [InlineData("--Rooftop__Five!!", "rooftop-five")]
    [InlineData("ملعب النخيل", "pitch")]
    [InlineData("ملعب 5", "5")]
    [InlineData("!?", "pitch")]
    public void A_name_becomes_an_address(string name, string slug) => Assert.Equal(slug, CatalogueSlugs.From(name, "pitch"));

    [Fact]
    public void A_long_name_is_cut_and_never_ends_with_a_hyphen()
    {
        Assert.Equal(new string('a', 64), CatalogueSlugs.From(new string('a', 120), "pitch"));
        Assert.Equal(new string('a', 63), CatalogueSlugs.From($"{new string('a', 63)} court", "pitch"));
    }

    [Fact]
    public void A_taken_address_gets_the_first_free_number()
    {
        Assert.Equal("park", CatalogueSlugs.Free("park", new HashSet<string> { "park-2" }));
        Assert.Equal("park-3", CatalogueSlugs.Free("park", new HashSet<string> { "park", "park-2", "park-4" }));
        var longest = new string('a', 64);
        Assert.Equal($"{new string('a', 62)}-2", CatalogueSlugs.Free(longest, new HashSet<string> { longest }));
    }
}
