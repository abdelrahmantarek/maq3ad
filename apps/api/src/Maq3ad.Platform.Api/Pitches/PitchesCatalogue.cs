using System.Security.Cryptography;
using System.Text;
using Maq3ad.Platform.Api.Common;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>The fictional places and pitches of the sample data. Ids follow from the slugs, so links survive a reseed.</summary>
internal static class PitchesCatalogue
{
    private static readonly int[] EveryDay = [0, 1, 2, 3, 4, 5, 6];

    /// <summary>Evenings from Sunday to Thursday and the whole weekend (Friday and Saturday).</summary>
    private static readonly PeakRule[] EveningsAndWeekend =
        [new([0, 1, 2, 3, 4], "17:00", "24:00"), new([5, 6], "00:00", "24:00")];

    private static readonly (string Slug, Localized Name, Localized City)[] AreaRows =
    [
        ("nakheel", new("حي النخيل", "Nakheel District"), SampleCities.Riyadh),
        ("waterfront", new("الواجهة البحرية", "Waterfront"), SampleCities.Jeddah),
        ("zaytoun", new("حي الزيتون", "Zaytoun District"), SampleCities.Dammam),
        ("rawda", new("حي الروضة", "Rawda District"), SampleCities.Dammam),
        ("centre", new("وسط المدينة", "City Centre"), SampleCities.Riyadh),
    ];

    private static readonly (string Slug, string Area, Localized Name, string[] Amenities)[] FacilityRows =
    [
        ("nakheel-park", "nakheel", new("مجمع النخيل الرياضي", "Nakheel Sports Park"), ["parking", "lights", "showers", "balls", "cafe"]),
        ("waterfront-park", "waterfront", new("مجمع الواجهة الرياضي", "Waterfront Sports Park"), ["parking", "lights", "showers", "lockers", "cafe"]),
        ("zaytoun-hall", "zaytoun", new("مجمع الزيتون الرياضي", "Zaytoun Sports Hall"), ["parking", "ac", "lockers", "cafe", "wifi"]),
        ("rawda-park", "rawda", new("مجمع الروضة الرياضي", "Rawda Sports Park"), ["parking", "lights", "showers", "balls"]),
        ("midan-hall", "centre", new("مجمع الميدان الرياضي", "Midan Sports Hall"), ["ac", "lockers", "showers", "balls", "wifi"]),
        ("centre-rooftop", "centre", new("سطح وسط المدينة", "City Centre Rooftop"), ["lights", "lockers", "balls", "wifi"]),
    ];

    public static IReadOnlyList<Area> Areas() =>
        [.. AreaRows.Select((row, index) => new Area
        {
            Id = IdOf("area", row.Slug), Slug = row.Slug, Name = row.Name, City = row.City, SortOrder = index,
        })];

    public static IReadOnlyList<Facility> Facilities(string timeZone) =>
        [.. FacilityRows.Select((row, index) =>
        {
            var (_, area, city) = AreaRows.Single(candidate => candidate.Slug == row.Area);
            return new Facility
            {
                Id = IdOf("facility", row.Slug),
                Slug = row.Slug,
                Name = row.Name,
                AreaId = IdOf("area", row.Area),
                Address = new Localized($"{area.Ar}، {city.Ar}", $"{area.En}, {city.En}"),
                TimeZone = timeZone,
                Amenities = row.Amenities,
                SortOrder = index,
            };
        })];

    public static IReadOnlyList<Pitch> Pitches() =>
    [
        Pitch(0, "nakheel-5", "nakheel-park", new("ملاعب النخيل", "Nakheel Pitches"), "football5", "turf", false, 10, 300, 450, "08:00", "24:00",
            new("ملعب خماسي بعشب صناعي حديث وإضاءة ليلية كاملة، مناسب لمباريات الأصدقاء بعد العمل.",
                "Five-a-side pitch with fresh artificial turf and full floodlights, ideal for after-work games.")),
        Pitch(1, "marsa-7", "waterfront-park", new("نادي المرسى", "Marsa Club"), "football7", "turf", false, 14, 480, 700, "09:00", "24:00",
            new("ملعب سباعي واسع بجوار البحر، مع غرف تبديل وكافيه يطل على الملعب.",
                "Spacious seven-a-side pitch by the sea, with changing rooms and a café overlooking the game.")),
        Pitch(2, "zaytoun-padel", "zaytoun-hall", new("بادل الزيتون", "Zaytoun Padel"), "padel", "turf", true, 4, 400, 560, "08:00", "23:00",
            new("ملعب بادل داخلي مكيّف بزجاج بانورامي، يصلح للعب في أي وقت من السنة.",
                "Air-conditioned indoor padel court with panoramic glass, playable all year round.")),
        Pitch(3, "rawda-tennis", "rawda-park", new("ملاعب الروضة للتنس", "Rawda Tennis Courts"), "tennis", "clay", false, 4, 260, 380, "07:00", "22:00",
            new("ملعب تنس ترابي وسط الأشجار، هادئ في الصباح ومضاء في المساء.",
                "Clay tennis court among the trees: quiet in the morning, floodlit in the evening.")),
        Pitch(4, "midan-basket", "midan-hall", new("صالة الميدان", "Midan Arena"), "basketball", "wood", true, 10, 350, 500, "10:00", "23:00",
            new("صالة كرة سلة بأرضية خشبية ولوحة نتائج إلكترونية في قلب المدينة.",
                "Hardwood basketball hall with an electronic scoreboard in the heart of the city.")),
        Pitch(5, "nakheel-padel", "nakheel-park", new("بادل النخيل", "Nakheel Padel"), "padel", "turf", false, 4, 320, 460, "08:00", "24:00",
            new("ملعب بادل مكشوف بإضاءة قوية، مع جلسة خارجية للانتظار.",
                "Open-air padel court with strong lighting and an outdoor seating area.")),
        Pitch(6, "centre-5", "centre-rooftop", new("خماسي السطح", "Rooftop Five"), "football5", "turf", false, 10, 360, 520, "10:00", "24:00",
            new("ملعب خماسي على سطح مبنى وسط المدينة بإطلالة مفتوحة وشباك أمان كاملة.",
                "Five-a-side pitch on a city-centre rooftop with open views and full safety netting.")),
        Pitch(7, "waterfront-tennis", "waterfront-park", new("تنس الواجهة", "Waterfront Tennis"), "tennis", "hard", false, 4, 300, 420, "07:00", "23:00",
            new("ملعب تنس بأرضية صلبة على بعد خطوات من الكورنيش.",
                "Hard-court tennis a few steps from the promenade.")),
    ];

    public static Guid IdOf(string kind, string slug) =>
        new(SHA256.HashData(Encoding.UTF8.GetBytes($"maq3ad/{kind}/{slug}")).AsSpan(0, 16));

    /// <param name="price">Off-peak price of an hour in whole riyals, as the catalogue lists it.</param>
    /// <param name="peakPrice">Peak price of an hour in whole riyals.</param>
    private static Pitch Pitch(
        int order, string slug, string facility, Localized name, string sport, string surface, bool indoor, int players,
        int price, int peakPrice, string opens, string closes, Localized description) => new()
        {
            Id = IdOf("pitch", slug),
            Slug = slug,
            FacilityId = IdOf("facility", facility),
            Name = name,
            Description = description,
            Sport = sport,
            Surface = surface,
            Indoor = indoor,
            Players = players,
            PriceMinor = price * 100L,
            PeakPriceMinor = peakPrice * 100L,
            SlotMinutes = 60,
            MaxSlots = 4,
            OpeningHours = [.. EveryDay.Select(day => new OpeningHours(day, opens, closes))],
            PeakRules = EveningsAndWeekend,
            SortOrder = order,
        };
}
