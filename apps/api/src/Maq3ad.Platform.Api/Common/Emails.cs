using System.Text.RegularExpressions;

namespace Maq3ad.Platform.Api.Common;

public static partial class Emails
{
    public const int MaxLength = 254;

    /// <summary>The trimmed address, or null when it cannot be one. Only a message proves that it exists.</summary>
    public static string? Clean(string? input)
    {
        var email = input?.Trim();
        return email is { Length: > 0 and <= MaxLength } && Address().IsMatch(email) ? email : null;
    }

    [GeneratedRegex("^[^@\\s<>\"(),:;\\\\\\[\\]]{1,64}@(?:[^@\\s.<>\"(),:;\\\\\\[\\]]+\\.)+[^@\\s.<>\"(),:;\\\\\\[\\]]{2,}$", RegexOptions.NonBacktracking)]
    private static partial Regex Address();
}
