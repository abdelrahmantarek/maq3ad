using System.Security.Cryptography;

namespace Maq3ad.Platform.Api.Common;

/// <summary>
/// References people read out loud: <c>MQ-7F3K-Q2ZD</c>. The alphabet has no 0/O or 1/I.
/// Codes are random (32^8 values); a unique index has the last word.
/// </summary>
public static class ReferenceCodes
{
    public const string Alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    public const string TicketOrder = "MQ";
    public const string PitchBooking = "ML";
    public const string Ticket = "TK";

    /// <summary>Length of a whole code, for the column.</summary>
    public const int Length = 12;

    public static string New(string prefix)
    {
        var random = RandomNumberGenerator.GetString(Alphabet, 8);
        return $"{prefix}-{random[..4]}-{random[4..]}";
    }

    /// <summary>
    /// Reads a code the way people type it (lower case, spaces, missing dashes) or returns null when
    /// it cannot be a code with this prefix.
    /// </summary>
    public static string? Normalize(string? input, string prefix)
    {
        if (input is null || input.Length > 32)
        {
            return null;
        }

        var letters = new string([.. input.Where(char.IsAsciiLetterOrDigit).Select(char.ToUpperInvariant)]);
        if (letters.Length != prefix.Length + 8 || !letters.StartsWith(prefix, StringComparison.Ordinal))
        {
            return null;
        }

        var body = letters[prefix.Length..];
        return body.All(Alphabet.Contains) ? $"{prefix}-{body[..4]}-{body[4..]}" : null;
    }
}
