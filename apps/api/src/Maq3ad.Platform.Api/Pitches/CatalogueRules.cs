using System.Globalization;
using System.Text;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Errors;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>What staff may write into the catalogue. The lengths are those of the columns.</summary>
internal static class CatalogueRules
{
    public const int AreaNameLength = 80;
    public const int CityLength = 80;
    public const int NameLength = 120;
    public const int AddressLength = 200;
    public const int DescriptionLength = 600;
    public const int MinPlayers = 2;

    /// <summary>As many as the customers' choice of a length has room for on a small phone.</summary>
    public const int MaxSlots = 6;

    /// <summary>Catches a price typed with too many zeros and keeps every total far from overflowing.</summary>
    public const long MaxPriceMinor = 100_000_00;

    /// <summary>
    /// The only length of a slot. The customers' site and the moving of bookings write prices per hour and count
    /// slots as hours, so any other length would show a wrong price until they can tell the two apart.
    /// </summary>
    public const int SlotMinutes = 60;

    public static readonly IReadOnlyList<string> Surfaces = ["turf", "hard", "clay", "wood"];

    /// <summary>In the order they are shown.</summary>
    public static readonly IReadOnlyList<string> Amenities =
        ["parking", "showers", "lights", "cafe", "lockers", "balls", "ac", "wifi"];

    /// <summary>A text that is needed in both languages; each of them is a field of its own.</summary>
    public static InputChecks BothLanguages(this InputChecks checks, Localized? text, string field, int max, bool lines = false) =>
        checks.Text(text?.Ar, $"{field}.ar", max, lines: lines).Text(text?.En, $"{field}.en", max, lines: lines);

    public static Localized Trimmed(this Localized text) => new(text.Ar.Trim(), text.En.Trim());

    public static InputChecks KnownAmenities(this InputChecks checks, IReadOnlyList<string>? amenities) =>
        checks.That(amenities is null || amenities.All(Amenities.Contains), "amenities", FieldErrors.Invalid);

    /// <summary>Each amenity once, in the order they are shown.</summary>
    public static string[] InOrder(IReadOnlyList<string> amenities) => [.. Amenities.Where(amenities.Contains)];
}

/// <summary>The names of the catalogue's rows in addresses.</summary>
internal static class CatalogueSlugs
{
    /// <summary>The length of the columns.</summary>
    public const int MaxLength = 64;

    /// <summary>
    /// The English name in small letters, digits and hyphens. A name without a single one of them gets the
    /// <paramref name="fallback"/>.
    /// </summary>
    public static string From(string englishName, string fallback)
    {
        var slug = new StringBuilder(englishName.Length);
        // Decomposing separates the marks of accented letters, so that "é" stays an "e".
        foreach (var character in englishName.Normalize(NormalizationForm.FormD))
        {
            if (char.IsAsciiLetterOrDigit(character))
            {
                slug.Append(char.ToLowerInvariant(character));
            }
            else if (character is not ('\'' or '’') && CharUnicodeInfo.GetUnicodeCategory(character) != UnicodeCategory.NonSpacingMark
                && slug.Length > 0 && slug[^1] != '-')
            {
                slug.Append('-');
            }
        }

        var text = Cut(slug.ToString(), MaxLength);
        return text.Length == 0 ? fallback : text;
    }

    /// <summary>The slug itself, or the first number from 2 on that nobody has.</summary>
    public static string Free(string slug, IReadOnlySet<string> taken)
    {
        var candidate = slug;
        for (var number = 2; taken.Contains(candidate); number++)
        {
            var suffix = $"-{number}";
            candidate = Cut(slug, MaxLength - suffix.Length) + suffix;
        }

        return candidate;
    }

    private static string Cut(string slug, int length) => (slug.Length > length ? slug[..length] : slug).TrimEnd('-');
}
