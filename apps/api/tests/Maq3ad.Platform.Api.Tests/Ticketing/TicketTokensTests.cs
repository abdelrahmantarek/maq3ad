using System.Security.Cryptography;
using Maq3ad.Platform.Api.Ticketing;

namespace Maq3ad.Platform.Api.Tests.Ticketing;

public sealed class TicketTokensTests
{
    private static readonly TicketTokens Tokens = new(RandomNumberGenerator.GetBytes(32));

    [Fact]
    public void A_token_leads_back_to_its_ticket_and_says_nothing_else()
    {
        var ticketId = Guid.NewGuid();
        var token = Tokens.Create(ticketId);

        Assert.Matches(@"^MQT1\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{22}$", token);
        Assert.True(Tokens.TryRead(token, out var read));
        Assert.Equal(ticketId, read);
    }

    [Fact]
    public void A_changed_or_foreign_token_is_refused()
    {
        var token = Tokens.Create(Guid.NewGuid());
        var other = Tokens.Create(Guid.NewGuid());
        var mixed = string.Join('.', "MQT1", token.Split('.')[1], other.Split('.')[2]);
        var foreign = new TicketTokens(RandomNumberGenerator.GetBytes(32)).Create(Guid.NewGuid());

        Assert.False(Tokens.TryRead(mixed, out _));
        Assert.False(Tokens.TryRead(foreign, out _));
    }

    [Theory]
    [InlineData("")]
    [InlineData("MQT1")]
    [InlineData("MQT1..")]
    [InlineData("MQT1.a.b")]
    [InlineData("MQT2.AAAAAAAAAAAAAAAAAAAAAA.AAAAAAAAAAAAAAAAAAAAAA")]
    [InlineData("MQT1.AAAAAAAAAAAAAAAAAAAAAA.AAAAAAAAAAAAAAAAAAAAAA")]
    [InlineData("MQT1.AAAAAAAAAAAAAAAAAAAAAA.AAAAAAAAAAAAAAAAAAAAAA.AAAA")]
    [InlineData("MQT1.%%%%%%%%%%%%%%%%%%%%%%.!!!!!!!!!!!!!!!!!!!!!!")]
    public void Anything_else_is_refused_quietly(string token) => Assert.False(Tokens.TryRead(token, out _));

    [Fact]
    public void A_short_key_is_refused() => Assert.Throws<ArgumentException>(() => new TicketTokens(new byte[16]));

    [Theory]
    [InlineData("TK-ABCD-2345", "TK-ABCD-2345")]
    [InlineData(" tk abcd 2345 ", "TK-ABCD-2345")]
    [InlineData("TKABCD2345", "TK-ABCD-2345")]
    [InlineData("TK-ABCD-234", null)]
    [InlineData("MQ-ABCD-2345", null)]
    [InlineData("TK-ABCD-2340", null)]
    [InlineData("", null)]
    public void Typed_codes_are_read_leniently(string typed, string? code) => Assert.Equal(code, TicketCodes.Normalize(typed));
}
