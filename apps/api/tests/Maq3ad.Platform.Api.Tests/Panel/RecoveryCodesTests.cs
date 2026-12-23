using Maq3ad.Platform.Api.Panel;

namespace Maq3ad.Platform.Api.Tests.Panel;

public sealed class RecoveryCodesTests
{
    [Fact]
    public void A_batch_is_ten_distinct_readable_codes()
    {
        var codes = RecoveryCodes.Generate();

        Assert.Equal(10, codes.Distinct().Count());
        Assert.All(codes, code => Assert.Matches("^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$", code));
        Assert.All(codes, code => Assert.True(RecoveryCodes.LooksLikeOne(SignInCode.Normalize(code)!)));
    }

    [Fact]
    public void A_code_is_found_however_it_was_typed()
    {
        var codes = RecoveryCodes.Generate();
        var salt = RecoveryCodes.NewSalt();
        var stored = codes.Select(code => RecoveryCodes.Hash(code, salt)).ToList();

        Assert.Equal(3, RecoveryCodes.Find(RecoveryCodes.Hash(codes[3].ToLowerInvariant().Replace("-", " "), salt), stored));
    }

    [Fact]
    public void A_wrong_code_or_another_salt_finds_nothing()
    {
        var codes = RecoveryCodes.Generate();
        var salt = RecoveryCodes.NewSalt();
        var stored = codes.Select(code => RecoveryCodes.Hash(code, salt)).ToList();

        Assert.Null(RecoveryCodes.Find(RecoveryCodes.Hash("AAAAA-AAAAA", salt), stored));
        Assert.Null(RecoveryCodes.Find(RecoveryCodes.Hash(codes[0], RecoveryCodes.NewSalt()), stored));
    }

    [Fact]
    public void An_authenticator_code_is_not_mistaken_for_a_recovery_code()
    {
        Assert.False(RecoveryCodes.LooksLikeOne("123456"));
        Assert.True(SignInCode.LooksLikeTotp("123456"));
        Assert.False(SignInCode.LooksLikeTotp("K7QXM2WRTP"));
    }
}
