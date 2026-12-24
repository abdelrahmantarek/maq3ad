using System.Text;
using System.Text.RegularExpressions;

namespace Maq3ad.Platform.Api.Common;

/// <summary>Phone numbers are stored in E.164 (<c>+201001234567</c>).</summary>
public static partial class Phones
{
    /// <summary>Column length: a plus sign and up to 15 digits.</summary>
    public const int MaxLength = 16;

    /// <summary>
    /// Accepts an international number, or a Saudi (<c>05…</c>) or Egyptian (<c>01…</c>) mobile number
    /// written locally, in Latin or Arabic digits with the usual separators. The two local forms differ in
    /// their second digit, so neither can be taken for the other. Returns null when it is not a phone number.
    /// </summary>
    public static string? Normalize(string? input)
    {
        if (string.IsNullOrWhiteSpace(input) || input.Length > 40)
        {
            return null;
        }

        var digits = new StringBuilder(input.Length);
        foreach (var character in input.Trim())
        {
            if (char.IsDigit(character))
            {
                digits.Append((char)('0' + (int)char.GetNumericValue(character)));
            }
            else if (character == '+' && digits.Length == 0)
            {
                digits.Append('+');
            }
            else if (!char.IsWhiteSpace(character) && character is not ('-' or '(' or ')' or '.'))
            {
                return null;
            }
        }

        var number = digits.ToString();
        if (number.StartsWith("00", StringComparison.Ordinal))
        {
            number = $"+{number[2..]}";
        }
        else if (SaudiMobile().IsMatch(number))
        {
            number = $"+966{number[1..]}";
        }
        else if (EgyptianMobile().IsMatch(number))
        {
            number = $"+20{number[1..]}";
        }

        return International().IsMatch(number) ? number : null;
    }

    /// <summary>What lists in the panel show: <c>••• ••• 4321</c> (AD-1). Empty stays empty.</summary>
    public static string Mask(string? phone) =>
        string.IsNullOrEmpty(phone) ? "" : $"••• ••• {phone[^Math.Min(4, phone.Length)..]}";

    [GeneratedRegex("^\\+[1-9][0-9]{7,14}\\z")]
    private static partial Regex International();

    [GeneratedRegex("^05[0-9]{8}\\z")]
    private static partial Regex SaudiMobile();

    [GeneratedRegex("^01[0125][0-9]{8}\\z")]
    private static partial Regex EgyptianMobile();
}
