using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Ticketing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Matches;

/// <summary>A match of the development data, placed relative to the day the data is created.</summary>
/// <param name="Day">Days from today, on the stadium's calendar.</param>
/// <param name="Kickoff">Local time.</param>
/// <param name="Competition">Slug.</param>
/// <param name="Round">Null for none.</param>
/// <param name="Home">Slug.</param>
/// <param name="Away">Slug.</param>
/// <param name="Stadium">Slug.</param>
/// <param name="PricePercent">Of the usual prices: finals cost more.</param>
/// <param name="Fill">Share of the seats that is already sold.</param>
/// <param name="SalesOpenDay">Days from today on which sales open; by default they already have.</param>
internal sealed record SeededMatch(
    int Day, TimeOnly Kickoff, string Competition, Localized? Round, string Home, string Away, string Stadium, int PricePercent, double Fill,
    int? SalesOpenDay = null);

/// <summary>The fictional league: eight teams, two competitions, a stadium in each of three cities and a season around today.</summary>
internal sealed class MatchesSeeder(PlatformDbContext db, IOptions<PlatformOptions> platform, TimeProvider time) : IDevelopmentSeeder
{
    private const string Cup = "silver-palm-cup";
    private const string League = "eight-oases-league";
    private const string Riyadh = "grand-oasis";
    private const string Jeddah = "blue-coral";
    private const string Dammam = "white-sail";

    /// <summary>The usual price of each category, in the smallest unit.</summary>
    private static readonly long[] Prices = [120_000, 75_000, 45_000, 25_000];

    /// <summary>
    /// Two matches are over, the third is less than 48 hours away (too late to cancel), the fifth is
    /// sold out and the last one is not on sale yet. The coming ones are shared out evenly among the stadiums, whose
    /// shapes differ. Where the last three and the fifth are played is also written in the migration that added the
    /// cities.
    /// </summary>
    public static readonly IReadOnlyList<SeededMatch> Season =
    [
        new(-9, new(20, 0), League, LeagueRound(5), "plateau-knights", "dune-tigers", Riyadh, 100, 0.78),
        new(-2, new(20, 0), Cup, GroupRound(1), "valley-lions", "coast-cheetahs", Riyadh, 125, 0.91),
        new(1, new(20, 0), Cup, GroupRound(2), "oasis-falcons", "marsa-stars", Riyadh, 125, 0.84),
        new(4, new(17, 30), League, LeagueRound(6), "harbour-waves", "plain-eagles", Jeddah, 100, 0.62),
        new(6, new(20, 0), Cup, GroupRound(2), "dune-tigers", "oasis-falcons", Dammam, 125, 1),
        new(8, new(20, 0), League, LeagueRound(6), "coast-cheetahs", "plateau-knights", Dammam, 100, 0.45),
        new(11, new(21, 0), League, LeagueRound(7), "marsa-stars", "valley-lions", Jeddah, 100, 0.3),
        new(13, new(17, 30), Cup, GroupRound(3), "plain-eagles", "harbour-waves", Riyadh, 125, 0.55),
        new(15, new(20, 0), League, LeagueRound(7), "oasis-falcons", "dune-tigers", Riyadh, 100, 0.22),
        new(18, new(20, 0), Cup, GroupRound(3), "plateau-knights", "coast-cheetahs", Riyadh, 125, 0.12),
        new(20, new(17, 30), League, LeagueRound(8), "valley-lions", "harbour-waves", Dammam, 100, 0.35),
        new(24, new(20, 0), League, LeagueRound(8), "marsa-stars", "plain-eagles", Jeddah, 100, 0.08),
        new(29, new(21, 0), Cup, new("نصف النهائي", "Semi-final"), "oasis-falcons", "plateau-knights", Dammam, 165, 0.03),
        new(38, new(20, 0), League, LeagueRound(10), "marsa-stars", "oasis-falcons", Jeddah, 100, 0, SalesOpenDay: 10),
    ];

    public int Order => 20;

    public async Task SeedAsync(CancellationToken cancellationToken)
    {
        if (await db.Matches.AnyAsync(cancellationToken))
        {
            return;
        }

        var competitions = Competitions();
        var teams = Teams();
        var stadiums = new Dictionary<string, Stadium>
        {
            [Riyadh] = await StadiumAsync(Riyadh, new("ملعب الواحة الكبير", "Grand Oasis Stadium"), SampleCities.Riyadh, cancellationToken),
            [Jeddah] = await StadiumAsync(Jeddah, new("ملعب المرجان الأزرق", "Blue Coral Stadium"), SampleCities.Jeddah, cancellationToken),
            [Dammam] = await StadiumAsync(Dammam, new("ملعب الشراع الأبيض", "White Sail Stadium"), SampleCities.Dammam, cancellationToken),
        };
        db.AddRange(competitions.Values);
        db.AddRange(teams.Values);
        db.AddRange(stadiums.Values);

        var now = time.Now();
        var taken = new HashSet<string>();
        foreach (var seeded in Season)
        {
            var match = NewMatch(
                seeded, competitions[seeded.Competition], teams[seeded.Home], teams[seeded.Away], stadiums[seeded.Stadium], taken, now);
            taken.Add(match.Slug);
            db.Add(match);
            db.Add(new SeatRevision { MatchId = match.Id });
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    private static Match NewMatch(
        SeededMatch seeded, Competition competition, Team home, Team away, Stadium stadium, IReadOnlySet<string> taken, DateTimeOffset now)
    {
        var zone = ZonedTime.Zone(stadium.TimeZone);
        var today = ZonedTime.LocalDate(now, zone);
        var kickoffAt = ZonedTime.ToUtc(today.AddDays(seeded.Day), seeded.Kickoff, zone);
        var opens = seeded.SalesOpenDay ?? Math.Min(seeded.Day - 28, -4);
        var match = new Match
        {
            Id = Guid.CreateVersion7(now),
            Slug = MatchesRules.FreeSlug($"{home.Slug}-v-{away.Slug}", taken),
            CompetitionId = competition.Id,
            Round = seeded.Round,
            HomeTeamId = home.Id,
            AwayTeamId = away.Id,
            StadiumId = stadium.Id,
            LayoutKey = stadium.LayoutKey,
            LayoutVersion = stadium.LayoutVersion,
            SeatCount = stadium.SeatCount,
            KickoffAt = kickoffAt,
            SalesOpenAt = ZonedTime.ToUtc(today.AddDays(opens), new TimeOnly(10, 0), zone),
            SalesCloseAt = kickoffAt.AddHours(-1),
            CreatedAt = now,
        };
        match.Prices.AddRange(stadium.Categories.Select(category => new MatchPrice
        {
            CategoryId = category.CategoryId,
            // Whole tens of riyals, as a box office would print them.
            PriceMinor = (long)Math.Round(Prices[category.CategoryId - 1] * seeded.PricePercent / 100m / 1000m) * 1000,
        }));
        return match;
    }

    private static Dictionary<string, Competition> Competitions() => new[]
    {
        new Competition { Id = Guid.CreateVersion7(), Slug = Cup, Name = new("كأس النخلة الفضية", "Silver Palm Cup") },
        new Competition { Id = Guid.CreateVersion7(), Slug = League, Name = new("دوري الواحات الثماني", "Eight Oases League") },
    }.ToDictionary(competition => competition.Slug);

    private static Dictionary<string, Team> Teams() => new[]
    {
        NewTeam("oasis-falcons", "صقور الواحة", "Oasis Falcons", "SQW", "#0f766e", "#f8fafc"),
        NewTeam("marsa-stars", "نجوم المرسى", "Marsa Stars", "NJM", "#1e3a8a", "#fbbf24"),
        NewTeam("plateau-knights", "فرسان الهضبة", "Plateau Knights", "FRH", "#b91c1c", "#f8fafc"),
        NewTeam("harbour-waves", "أمواج الميناء", "Harbour Waves", "AMJ", "#0ea5e9", "#0c4a6e"),
        NewTeam("dune-tigers", "نمور الكثبان", "Dune Tigers", "NMR", "#ea580c", "#111827"),
        NewTeam("plain-eagles", "نسور السهل", "Plain Eagles", "NSR", "#15803d", "#f8fafc"),
        NewTeam("valley-lions", "أسود الوادي", "Valley Lions", "USD", "#7f1d1d", "#facc15"),
        NewTeam("coast-cheetahs", "فهود الساحل", "Coast Cheetahs", "FHD", "#6d28d9", "#f8fafc"),
    }.ToDictionary(team => team.Slug);

    private static Team NewTeam(string slug, string ar, string en, string shortName, string primary, string secondary) => new()
    {
        Id = Guid.CreateVersion7(),
        Slug = slug,
        Name = new Localized(ar, en),
        Short = shortName,
        PrimaryColor = primary,
        SecondaryColor = secondary,
    };

    private async Task<Stadium> StadiumAsync(string slug, Localized name, Localized city, CancellationToken cancellationToken)
    {
        var layout = await db.StadiumLayoutVersions.Include(row => row.Categories)
            .Where(row => row.Key == slug).OrderByDescending(row => row.CreatedAt).FirstOrDefaultAsync(cancellationToken)
            ?? throw new InvalidOperationException($"The layout {slug} is not in the database. Run 'db migrate'.");
        var stadium = new Stadium
        {
            Id = Guid.CreateVersion7(),
            Slug = slug,
            Name = name,
            City = city,
            TimeZone = platform.Value.TimeZone,
            LayoutKey = layout.Key,
            LayoutVersion = layout.Version,
            SeatCount = layout.SeatCount,
        };
        stadium.Categories.AddRange(
        [
            new SeatCategory { CategoryId = 1, Name = new("الفئة الأولى", "Category 1"), Color = "#f5c542" },
            new SeatCategory { CategoryId = 2, Name = new("الفئة الثانية", "Category 2"), Color = "#38bdf8" },
            new SeatCategory { CategoryId = 3, Name = new("الفئة الثالثة", "Category 3"), Color = "#a78bfa" },
            new SeatCategory { CategoryId = 4, Name = new("الفئة الرابعة", "Category 4"), Color = "#4ade80" },
        ]);
        if (layout.Categories.Count == 0)
        {
            layout.Categories.AddRange(stadium.Categories.Select(category => new StadiumLayoutCategory
            {
                CategoryId = category.CategoryId, Name = category.Name, Color = category.Color,
            }));
        }

        return stadium;
    }

    private static Localized GroupRound(int number) =>
        new($"دور المجموعات · الجولة {ArabicDigits(number)}", $"Group stage · Round {number}");

    private static Localized LeagueRound(int number) => new($"الجولة {ArabicDigits(number)}", $"Round {number}");

    private static string ArabicDigits(int number) => string.Concat($"{number}".Select(digit => (char)(digit - '0' + '٠')));
}
