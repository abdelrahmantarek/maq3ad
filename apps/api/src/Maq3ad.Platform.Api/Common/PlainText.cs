namespace Maq3ad.Platform.Api.Common;

/// <summary>
/// Which characters a text from outside may contain. Control characters break the database, the log and files; the
/// characters that override the reading direction can make a name look like something else to staff. The ordinary
/// direction marks (LRM, RLM, ALM) belong to mixed Arabic and English text and are fine.
/// </summary>
public static class PlainText
{
    /// <summary>True when no field at all could accept this text. Line breaks and tabs are left to the field's own check.</summary>
    public static bool IsBroken(string text) => text.Any(character =>
        (char.IsControl(character) && character is not ('\n' or '\r' or '\t')) || OverridesDirection(character));

    /// <summary>One line without control characters. Null and empty texts are fine.</summary>
    public static bool IsLine(string? text) => text is null || text.All(IsVisible);

    /// <summary>Like <see cref="IsLine"/>, but new lines (<c>\n</c>, what a text area sends) are allowed.</summary>
    public static bool IsLines(string? text) => text is null || text.All(character => character == '\n' || IsVisible(character));

    private static bool IsVisible(char character) =>
        !char.IsControl(character) && character is not ('\u2028' or '\u2029') && !OverridesDirection(character);

    private static bool OverridesDirection(char character) =>
        character is (>= '\u202A' and <= '\u202E') or (>= '\u2066' and <= '\u2069');
}
