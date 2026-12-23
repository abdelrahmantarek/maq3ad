using Maq3ad.Platform.Api.Panel;

namespace Maq3ad.Platform.Api.Tests.Panel;

public sealed class ContactMaskTests
{
    [Theory]
    [InlineData("+201000004321", "••• ••• 4321")]
    [InlineData("0100 000 4321", "••• ••• 4321")]
    [InlineData("12345", "••• •••")]
    [InlineData("", null)]
    [InlineData(null, null)]
    public void Phones_keep_their_last_four_digits(string? phone, string? masked) =>
        Assert.Equal(masked, ContactMask.Phone(phone));

    [Theory]
    [InlineData("nour@example.com", "n•••@example.com")]
    [InlineData("n@example.com", "•••@example.com")]
    [InlineData("not-an-address", "•••")]
    [InlineData("nour@", "•••")]
    [InlineData(null, null)]
    public void Addresses_keep_one_letter_and_the_domain(string? email, string? masked) =>
        Assert.Equal(masked, ContactMask.Email(email));
}
