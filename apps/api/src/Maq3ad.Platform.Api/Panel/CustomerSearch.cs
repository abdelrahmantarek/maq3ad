using System.Text;
using Maq3ad.Platform.Api.Common;

namespace Maq3ad.Platform.Api.Panel;

/// <summary>Turns what staff type into LIKE patterns. The backslash is the escape character.</summary>
public static class CustomerSearch
{
    public const string Escape = "\\";

    private const int FewestPhoneDigits = 3;

    /// <summary>
    /// Matches anywhere in a name or an address. Letters that Arabic names are commonly typed with
    /// in more than one way (أ/ا, ة/ه, ى/ي) match any single character.
    /// </summary>
    public static string TextPattern(string typed)
    {
        var pattern = new StringBuilder("%", typed.Length + 2);
        foreach (var character in typed.Trim())
        {
            pattern.Append(character switch
            {
                '%' or '_' or '\\' => $"{Escape}{character}",
                'ا' or 'أ' or 'إ' or 'آ' or 'ة' or 'ه' or 'ى' or 'ي' => "_",
                _ => character.ToString(),
            });
        }

        return pattern.Append('%').ToString();
    }

    /// <summary>Matches a stored E.164 number by all or some of its digits; null when nobody typed a number.</summary>
    public static string? PhonePattern(string typed)
    {
        if (Phones.Normalize(typed) is { } whole)
        {
            return whole;
        }

        var digits = new StringBuilder();
        foreach (var character in typed)
        {
            if (char.IsDigit(character))
            {
                digits.Append((char)('0' + (int)char.GetNumericValue(character)));
            }
            else if (!char.IsWhiteSpace(character) && character is not ('+' or '-' or '(' or ')' or '.'))
            {
                return null;
            }
        }

        // The local form starts with a zero that the stored number does not have.
        var number = digits.ToString().TrimStart('0');
        return number.Length < FewestPhoneDigits ? null : $"%{number}%";
    }
}
