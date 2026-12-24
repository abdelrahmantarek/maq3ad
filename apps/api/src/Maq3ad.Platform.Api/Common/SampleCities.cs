namespace Maq3ad.Platform.Api.Common;

/// <summary>The cities of the sample data. They are real; everything in them is made up.</summary>
internal static class SampleCities
{
    public static Localized Riyadh => new("الرياض", "Riyadh");

    public static Localized Jeddah => new("جدة", "Jeddah");

    public static Localized Dammam => new("الدمام", "Dammam");
}
