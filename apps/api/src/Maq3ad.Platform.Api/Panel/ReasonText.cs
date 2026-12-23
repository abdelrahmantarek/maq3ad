using System.Text.RegularExpressions;

namespace Maq3ad.Platform.Api.Panel;

/// <summary>
/// Staff write a reason when they erase someone, and people write names into reasons. The audit
/// log keeps the reason without them, or the erasure would not be one (AC-4).
/// </summary>
public static partial class ReasonText
{
    private const string Removed = "…";
    private const int ShortestNamePart = 2;

    /// <param name="reason">As typed.</param>
    /// <param name="known">The person's name, e-mail and phone, where there are any.</param>
    public static string WithoutPerson(string reason, params string?[] known)
    {
        var text = Address().Replace(reason.Trim(), Removed);
        text = Number().Replace(text, Removed);
        var parts = known
            .OfType<string>()
            .SelectMany(value => value.Split([' ', '\t'], StringSplitOptions.RemoveEmptyEntries).Append(value))
            .Where(part => part.Length >= ShortestNamePart)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderByDescending(part => part.Length);
        foreach (var part in parts)
        {
            text = text.Replace(part, Removed, StringComparison.OrdinalIgnoreCase);
        }

        return text;
    }

    [GeneratedRegex(@"\S+@\S+")]
    private static partial Regex Address();

    /// <summary>Five digits or more in any script, however they are grouped.</summary>
    [GeneratedRegex(@"\+?\d(?:[\s().-]*\d){4,}")]
    private static partial Regex Number();
}
