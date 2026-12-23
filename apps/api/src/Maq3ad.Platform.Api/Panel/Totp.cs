using System.Buffers.Binary;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace Maq3ad.Platform.Api.Panel;

/// <summary>
/// Time-based one-time codes (RFC 6238) with the parameters every authenticator app defaults to:
/// HMAC-SHA1, 30-second steps, six digits. Pure functions: the caller owns the clock and the
/// storage of the last accepted step.
/// </summary>
public static class Totp
{
    public const int Digits = 6;
    public const int StepSeconds = 30;

    /// <summary>Steps accepted before and after the current one, for clocks that drift.</summary>
    public const int DriftSteps = 1;

    private const int SecretBytes = 20;
    private const int Modulus = 1_000_000;

    public static byte[] NewSecret() => RandomNumberGenerator.GetBytes(SecretBytes);

    public static long StepAt(DateTimeOffset at) => at.ToUnixTimeSeconds() / StepSeconds;

    public static DateTimeOffset StartOf(long step) => DateTimeOffset.FromUnixTimeSeconds(step * StepSeconds);

    public static string CodeAt(byte[] secret, DateTimeOffset at) => CodeForStep(secret, StepAt(at));

    public static string CodeForStep(byte[] secret, long step)
    {
        Span<byte> counter = stackalloc byte[sizeof(long)];
        BinaryPrimitives.WriteInt64BigEndian(counter, step);
        Span<byte> hash = stackalloc byte[HMACSHA1.HashSizeInBytes];
        HMACSHA1.HashData(secret, counter, hash);

        var offset = hash[^1] & 0x0F;
        var number = BinaryPrimitives.ReadInt32BigEndian(hash[offset..]) & int.MaxValue;
        return (number % Modulus).ToString("D6", CultureInfo.InvariantCulture);
    }

    /// <summary>
    /// The step a code belongs to, or null when it is wrong, outside the drift window, or not
    /// newer than the last accepted step: an accepted code can never be used a second time.
    /// </summary>
    public static long? Match(byte[] secret, string code, DateTimeOffset at, long? lastAcceptedStep)
    {
        if (code.Length != Digits)
        {
            return null;
        }
        var given = Encoding.UTF8.GetBytes(code);
        var current = StepAt(at);
        long? match = null;
        // Every candidate is computed and compared, so timing does not tell which step was close.
        for (var step = current - DriftSteps; step <= current + DriftSteps; step++)
        {
            var expected = Encoding.UTF8.GetBytes(CodeForStep(secret, step));
            if (CryptographicOperations.FixedTimeEquals(expected, given)
                && (lastAcceptedStep is null || step > lastAcceptedStep))
            {
                match ??= step;
            }
        }
        return match;
    }

    /// <summary>The key as people type it: base32 in groups of four.</summary>
    public static string FormatKey(byte[] secret) =>
        string.Join(' ', Base32.Encode(secret).Chunk(4).Select(group => new string(group)));

    public static string Uri(string issuer, string account, byte[] secret)
    {
        var label = $"{System.Uri.EscapeDataString(issuer)}:{System.Uri.EscapeDataString(account)}";
        return $"otpauth://totp/{label}?secret={Base32.Encode(secret)}"
            + $"&issuer={System.Uri.EscapeDataString(issuer)}&algorithm=SHA1&digits={Digits}&period={StepSeconds}";
    }
}
