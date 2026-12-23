using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;

namespace Maq3ad.Platform.Api.Auth;

/// <summary>Random secrets that are shown once and stored as a hash.</summary>
public static class Tokens
{
    /// <summary>256 random bits, URL-safe (43 characters).</summary>
    public static string New() => Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32));

    /// <summary>
    /// A plain SHA-256 is enough: the input is random and long, so there is nothing to guess.
    /// Never use it for a password.
    /// </summary>
    public static byte[] Hash(string token) => SHA256.HashData(Encoding.UTF8.GetBytes(token));

    /// <summary>Cheap test before asking the database.</summary>
    public static bool LooksValid(string? token) =>
        token is { Length: 43 } && token.All(character => char.IsAsciiLetterOrDigit(character) || character is '-' or '_');
}
