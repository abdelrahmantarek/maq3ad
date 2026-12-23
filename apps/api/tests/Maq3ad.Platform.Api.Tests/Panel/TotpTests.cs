using System.Text;
using Maq3ad.Platform.Api.Panel;

namespace Maq3ad.Platform.Api.Tests.Panel;

public sealed class TotpTests
{
    private static readonly byte[] RfcSecret = Encoding.ASCII.GetBytes("12345678901234567890");
    private static readonly DateTimeOffset Now = new(2027, 1, 22, 18, 0, 0, TimeSpan.Zero);

    // RFC 6238 appendix B, SHA-1 rows, last six of the eight digits.
    [Theory]
    [InlineData(59, "287082")]
    [InlineData(1111111109, "081804")]
    [InlineData(1111111111, "050471")]
    [InlineData(1234567890, "005924")]
    [InlineData(2000000000, "279037")]
    [InlineData(20000000000, "353130")]
    public void Codes_match_the_published_vectors(long unixSeconds, string expected) =>
        Assert.Equal(expected, Totp.CodeAt(RfcSecret, DateTimeOffset.FromUnixTimeSeconds(unixSeconds)));

    [Theory]
    [InlineData(-1, true)]
    [InlineData(0, true)]
    [InlineData(1, true)]
    [InlineData(-2, false)]
    [InlineData(2, false)]
    public void One_step_of_drift_is_accepted_either_way(int drift, bool accepted)
    {
        var secret = Totp.NewSecret();
        var step = Totp.StepAt(Now) + drift;
        // A code is six digits, so another step in the window can repeat it once in a while.
        var window = Enumerable.Range(-Totp.DriftSteps, 3).Select(offset => Totp.CodeForStep(secret, Totp.StepAt(Now) + offset));
        var code = Totp.CodeForStep(secret, step);
        if (!accepted && window.Contains(code))
        {
            return;
        }

        Assert.Equal(accepted, Totp.Match(secret, code, Now, null) is not null);
    }

    [Fact]
    public void An_accepted_code_is_refused_the_second_time()
    {
        var code = Totp.CodeAt(RfcSecret, Now);

        var accepted = Totp.Match(RfcSecret, code, Now, null);

        Assert.Equal(Totp.StepAt(Now), accepted);
        Assert.Null(Totp.Match(RfcSecret, code, Now, accepted));
        Assert.Null(Totp.Match(RfcSecret, code, Now.AddSeconds(Totp.StepSeconds), accepted));
    }

    [Fact]
    public void An_older_code_is_refused_once_a_newer_one_was_accepted()
    {
        var previous = Totp.CodeForStep(RfcSecret, Totp.StepAt(Now) - 1);

        Assert.Null(Totp.Match(RfcSecret, previous, Now, Totp.StepAt(Now)));
    }

    [Theory]
    [InlineData("")]
    [InlineData("12345")]
    [InlineData("1234567")]
    [InlineData("abcdef")]
    public void Anything_that_is_not_the_code_is_refused(string code) =>
        Assert.Null(Totp.Match(RfcSecret, code, Now, null));

    [Fact]
    public void Secrets_are_long_random_and_survive_base32()
    {
        var secret = Totp.NewSecret();

        Assert.Equal(20, secret.Length);
        Assert.NotEqual(secret, Totp.NewSecret());
        Assert.Equal(secret, Base32.Decode(Totp.FormatKey(secret)));
        Assert.Matches("^([A-Z2-7]{4} ){7}[A-Z2-7]{4}$", Totp.FormatKey(secret));
    }

    [Theory]
    [InlineData("f", "MY")]
    [InlineData("fo", "MZXQ")]
    [InlineData("foo", "MZXW6")]
    [InlineData("foob", "MZXW6YQ")]
    [InlineData("fooba", "MZXW6YTB")]
    [InlineData("foobar", "MZXW6YTBOI")]
    public void Base32_matches_the_published_vectors(string text, string encoded)
    {
        Assert.Equal(encoded, Base32.Encode(Encoding.ASCII.GetBytes(text)));
        Assert.Equal(text, Encoding.ASCII.GetString(Base32.Decode(encoded)));
    }

    [Fact]
    public void The_uri_carries_what_an_authenticator_needs()
    {
        var uri = Totp.Uri("Maq3ad", "admin@maq3ad.test", RfcSecret);

        Assert.Equal(
            "otpauth://totp/Maq3ad:admin%40maq3ad.test?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"
            + "&issuer=Maq3ad&algorithm=SHA1&digits=6&period=30",
            uri);
    }

    [Theory]
    [InlineData("123 456", "123456")]
    [InlineData("١٢٣٤٥٦", "123456")]
    [InlineData("۱۲۳۴۵۶", "123456")]
    [InlineData("k7qxm-2wrtp", "K7QXM2WRTP")]
    [InlineData(" K7QXM – 2WRTP ", "K7QXM2WRTP")]
    [InlineData("\u200f123456", "123456")]
    public void Typed_codes_are_normalized(string typed, string expected) =>
        Assert.Equal(expected, SignInCode.Normalize(typed));

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("12<456")]
    [InlineData("رمز")]
    public void Unusable_entries_become_null(string? typed) => Assert.Null(SignInCode.Normalize(typed));
}
