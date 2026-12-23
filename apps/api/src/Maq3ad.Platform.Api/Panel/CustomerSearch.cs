using System.Text;
using Maq3ad.Platform.Api.Common;

namespace Maq3ad.Platform.Api.Panel;

/// <summary>Turns what staff type into LIKE patterns. The backslash is the escape character.</summary>
public static class CustomerSearch
{
    public const string Escape = "\\";

    /// <summary>As many digits as lists show of every number.</summary>
    private const int ShownPhoneDigits = 4;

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

    /// <summary>
    /// Matches a stored E.164 number in two cases only: the whole number, or exactly the last four
    /// digits, which the list shows anyway. A search by any other part would confirm guesses, and so
    /// give away digit by digit what only an audited call may reveal. Null when neither was typed.
    /// </summary>
    public static string? PhonePattern(string typed)
    {
        if (Phones.Normalize(typed) is { } whole)
        {
            return whole;
        }

        var ending = typed.Trim();
        return ending.Length == ShownPhoneDigits && ending.All(char.IsDigit)
            ? $"%{string.Concat(ending.Select(digit => (char)('0' + (int)char.GetNumericValue(digit))))}"
            : null;
    }
}
