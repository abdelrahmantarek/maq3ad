using System.Security.Cryptography;
using System.Text;

namespace Maq3ad.Platform.Api.Panel;

/// <summary>
/// Single-use codes that replace the authenticator when the phone is lost. They are shown once
/// and stored only as salted, slow hashes; one salt per batch keeps a check at one derivation.
/// </summary>
public static class RecoveryCodes
{
    public const int Count = 10;
    public const int Length = 10;
    public const int SaltBytes = 16;
    public const int HashBytes = 32;

    // No 0/O or 1/I: the codes get written on paper.
    private const string Alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private const int Iterations = 100_000;

    /// <summary>Ten distinct codes as shown to the person, e.g. <c>K7QXM-2WRTP</c>.</summary>
    public static IReadOnlyList<string> Generate()
    {
        var codes = new HashSet<string>(StringComparer.Ordinal);
        while (codes.Count < Count)
        {
            var code = RandomNumberGenerator.GetString(Alphabet, Length);
            codes.Add($"{code[..(Length / 2)]}-{code[(Length / 2)..]}");
        }
        return [.. codes];
    }

    public static byte[] NewSalt() => RandomNumberGenerator.GetBytes(SaltBytes);

    /// <summary>True when a normalized entry has the shape of a recovery code.</summary>
    public static bool LooksLikeOne(string normalized) =>
        normalized.Length == Length && normalized.All(character => Alphabet.Contains(character, StringComparison.Ordinal));

    /// <param name="code">A code in the shown or the normalized form.</param>
    /// <param name="salt">The salt of the batch the code belongs to.</param>
    public static byte[] Hash(string code, byte[] salt) =>
        Rfc2898DeriveBytes.Pbkdf2(
            Encoding.UTF8.GetBytes(SignInCode.Normalize(code) ?? string.Empty),
            salt, Iterations, HashAlgorithmName.SHA256, HashBytes);

    /// <summary>The index of the stored hash that matches, or null.</summary>
    public static int? Find(byte[] hash, IReadOnlyList<byte[]> stored)
    {
        int? found = null;
        for (var index = 0; index < stored.Count; index++)
        {
            if (CryptographicOperations.FixedTimeEquals(hash, stored[index]))
            {
                found ??= index;
            }
        }
        return found;
    }
}
