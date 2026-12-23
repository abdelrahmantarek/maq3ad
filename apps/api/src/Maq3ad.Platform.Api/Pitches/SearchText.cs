using System.Globalization;
using System.Text;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>Makes names comparable the way people type them, in Arabic and in English.</summary>
public static class SearchText
{
    /// <summary>
    /// Drops diacritics, tatweel and case, unifies the forms of alef, yaa and taa marbuta and the Arabic digits, and
    /// collapses spaces.
    /// </summary>
    public static string Fold(string? text)
    {
        if (string.IsNullOrWhiteSpace(text))
        {
            return "";
        }

        var folded = new StringBuilder(text.Length);
        // Decomposing separates the marks of accented letters (é, أ), which are then skipped like the harakat.
        foreach (var character in text.Normalize(NormalizationForm.FormD))
        {
            if (char.GetUnicodeCategory(character) is UnicodeCategory.NonSpacingMark or UnicodeCategory.Format
                || character == 'ـ')
            {
                continue;
            }

            if (char.IsWhiteSpace(character))
            {
                if (folded.Length > 0 && folded[^1] != ' ')
                {
                    folded.Append(' ');
                }

                continue;
            }

            folded.Append(character switch
            {
                'ٱ' => 'ا',
                'ة' => 'ه',
                'ى' or 'ی' => 'ي',
                'ک' => 'ك',
                _ when char.IsDigit(character) => (char)('0' + (int)char.GetNumericValue(character)),
                _ => char.ToLowerInvariant(character),
            });
        }

        return folded.ToString().TrimEnd();
    }
}
