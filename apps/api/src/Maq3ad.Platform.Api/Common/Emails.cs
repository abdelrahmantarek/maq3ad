using System.Globalization;
using System.Text.RegularExpressions;

namespace Maq3ad.Platform.Api.Common;

public static partial class Emails
{
    public const int MaxLength = 254;

    /// <summary>The trimmed address, or null when it cannot be one. Only a message proves that it exists.</summary>
    public static string? Clean(string? input)
    {
        var email = input?.Trim();
        return email is { Length: > 0 and <= MaxLength } && !email.Any(IsInvisible) && Address().IsMatch(email) ? email : null;
    }

    /// <summary>Control and formatting characters: two addresses that look the same must be the same.</summary>
    private static bool IsInvisible(char character) =>
        char.IsControl(character) || char.GetUnicodeCategory(character) == UnicodeCategory.Format;

    [GeneratedRegex("^[^@\\s<>\"(),:;\\\\\\[\\]]{1,64}@(?:[^@\\s.<>\"(),:;\\\\\\[\\]]+\\.)+[^@\\s.<>\"(),:;\\\\\\[\\]]{2,}\\z", RegexOptions.NonBacktracking)]
    private static partial Regex Address();
}
