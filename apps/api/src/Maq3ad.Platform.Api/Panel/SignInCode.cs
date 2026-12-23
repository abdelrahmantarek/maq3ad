using System.Globalization;
using System.Text;

namespace Maq3ad.Platform.Api.Panel;

/// <summary>What a person typed into the "code" field: an authenticator code or a recovery code.</summary>
public static class SignInCode
{
    private const int MaxLength = 64;

    /// <summary>
    /// Drops spaces and dashes, upper-cases letters and turns the digits of any script into
    /// 0-9, since an Arabic keyboard types ٤ where the app shows 4. Null when nothing usable is left.
    /// </summary>
    public static string? Normalize(string? typed)
    {
        if (string.IsNullOrWhiteSpace(typed) || typed.Length > MaxLength)
        {
            return null;
        }
        var clean = new StringBuilder(typed.Length);
        foreach (var character in typed)
        {
            if (char.IsWhiteSpace(character) || char.GetUnicodeCategory(character) is
                UnicodeCategory.DashPunctuation or UnicodeCategory.Format)
            {
                continue;
            }
            if (char.IsDigit(character))
            {
                clean.Append((char)('0' + (int)char.GetNumericValue(character)));
            }
            else if (char.IsAsciiLetter(character))
            {
                clean.Append(char.ToUpperInvariant(character));
            }
            else
            {
                return null;
            }
        }
        return clean.Length == 0 ? null : clean.ToString();
    }

    public static bool LooksLikeTotp(string normalized) =>
        normalized.Length == Totp.Digits && normalized.All(char.IsAsciiDigit);
}
