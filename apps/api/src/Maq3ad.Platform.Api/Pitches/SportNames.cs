using Maq3ad.Platform.Api.Common;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>The sports a pitch can be for, and what people call them.</summary>
internal static class SportNames
{
    private static readonly Dictionary<string, Localized> Names = new()
    {
        ["football5"] = new("كرة قدم خماسية", "Five-a-side football"),
        ["football7"] = new("كرة قدم سباعية", "Seven-a-side football"),
        ["padel"] = new("بادل", "Padel"),
        ["tennis"] = new("تنس", "Tennis"),
        ["basketball"] = new("كرة سلة", "Basketball"),
    };

    public static bool IsKnown(string sport) => Names.ContainsKey(sport);

    public static Localized Of(string sport) => Names[sport];
}
