using Maq3ad.Platform.Api.Panel;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Tests.Panel;

public sealed class TextRulesTests
{
    [Theory]
    [InlineData("Nour asked by phone", "… asked by phone")]
    [InlineData("طلب نور المحو", "طلب … المحو")]
    [InlineData("wrote from nour@example.com", "wrote from …")]
    [InlineData("call +20 100-777-4321 back", "call … back")]
    [InlineData("اتصل من ٠١٠٠٧٧٧٤٣٢١", "اتصل من …")]
    [InlineData("order 1234, second request", "order 1234, second request")]
    public void AC4_a_reason_keeps_its_meaning_but_not_the_person(string reason, string kept) =>
        Assert.Equal(kept, ReasonText.WithoutPerson(reason, "Nour", "نور", null, ""));

    [Theory]
    [InlineData("01007774321", "+201007774321")]
    [InlineData("+20 100-777-4321", "+201007774321")]
    [InlineData("00201007774321", "+201007774321")]
    [InlineData("0507774321", "+966507774321")]
    [InlineData(" 4321 ", "%4321")]
    [InlineData("٠٣٢١", "%0321")]
    [InlineData("74321", null)]
    [InlineData("321", null)]
    [InlineData("0100777", null)]
    [InlineData("1007774321", null)]
    [InlineData("+4321", null)]
    [InlineData("nour", null)]
    [InlineData("room 1234", null)]
    public void Phones_are_searched_whole_or_by_the_last_four_digits(string typed, string? pattern) =>
        Assert.Equal(pattern, CustomerSearch.PhonePattern(typed));

    [Fact]
    public void A_sealed_secret_opens_only_for_its_owner_and_key()
    {
        var box = Box("a-key-of-some-length-0123456789-0123456789");
        var owner = Guid.NewGuid();
        var secret = Totp.NewSecret();
        var sealedSecret = box.Seal(secret, owner);

        Assert.Equal(secret, box.Open(sealedSecret, owner));
        Assert.NotEqual(sealedSecret, box.Seal(secret, owner));
        Assert.Null(box.Open(sealedSecret, Guid.NewGuid()));
        Assert.Null(Box("another-key-of-some-length-0123456789-012").Open(sealedSecret, owner));
        sealedSecret[^1] ^= 1;
        Assert.Null(box.Open(sealedSecret, owner));
        Assert.Null(box.Open([], owner));

        static SecretBox Box(string key) => new(Options.Create(new PanelOptions { TwoFactorKey = key }));
    }

    [Fact]
    public void Temporary_passwords_are_long_and_never_repeat()
    {
        var passwords = Enumerable.Range(0, 200).Select(_ => StaffPasswords.Temporary()).ToList();

        Assert.Equal(200, passwords.Distinct().Count());
        Assert.All(passwords, password => Assert.True(Maq3ad.Platform.Api.Auth.PasswordCheck.IsAcceptable(password) && password.Length == 16));
    }
}
