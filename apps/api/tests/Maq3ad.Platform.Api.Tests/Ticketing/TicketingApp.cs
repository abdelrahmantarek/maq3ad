using System.Collections.Concurrent;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Matches;
using Maq3ad.Platform.Api.Tests.Harness;
using Maq3ad.Platform.Api.Ticketing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Ticketing;

/// <summary>
/// The application with teams, a competition and the stadiums, but without matches: each test plans
/// its own, so that tests sharing the database do not get into each other's way.
/// </summary>
public class TicketingApp : TestApp, IAsyncLifetime
{
    /// <summary>What category 1 costs in the matches made here; category <c>n</c> costs an n-th of it.</summary>
    public const long Price = 120_000;

    /// <summary>The first seat of a block of category 1; the 24 after it are in the same row.</summary>
    public const int FirstClass = 2504;

    /// <summary>The basket each customer was shown last, for requests that are sent when it is gone.</summary>
    private readonly ConcurrentDictionary<(TestClient Customer, Guid MatchId), Summary> shown = new();

    private Stadium stadium = null!;
    private Guid competitionId;
    private Guid[] teamIds = [];

    public TicketingApp()
    {
    }

    protected TicketingApp(TestAppSettings settings)
        : base(settings)
    {
    }

    public static readonly object Contact = new { name = "Mona Example", phone = "+201001234567" };

    public static readonly object Acceptance = new { terms = true, termsVersion = "2026-12-24.2" };

    public Stadium Stadium => stadium;

    public Guid CompetitionId => competitionId;

    public IReadOnlyList<Guid> TeamIds => teamIds;

    Task IAsyncLifetime.InitializeAsync() => InitializeSeasonAsync();

    /// <summary>For tests that prepare more than this: an interface cannot be called through <c>base</c>.</summary>
    protected async Task InitializeSeasonAsync()
    {
        await InitializeAsync();
        await UseAsync(async services =>
        {
            var catalogue = services.GetServices<IDevelopmentSeeder>().OfType<MatchesSeeder>().Single();
            await catalogue.SeedAsync(CancellationToken.None);
            var db = services.GetRequiredService<PlatformDbContext>();
            await db.SeatRevisions.ExecuteDeleteAsync();
            await db.Matches.ExecuteDeleteAsync();
            stadium = await db.Stadiums.AsNoTracking().Include(row => row.Categories).SingleAsync(row => row.Slug == "grand-oasis");
            competitionId = await db.Competitions.OrderBy(row => row.Slug).Select(row => row.Id).FirstAsync();
            teamIds = await db.Teams.OrderBy(team => team.Slug).Select(team => team.Id).ToArrayAsync();
        });
    }

    /// <summary>A match that is on sale and starts in ten days, unless told otherwise.</summary>
    public async Task<Guid> MatchAsync(
        TimeSpan? kickoffIn = null, TimeSpan? salesOpenIn = null, TimeSpan? salesCloseIn = null, bool paused = false,
        params int[] categories)
    {
        var kickoffAt = MatchesRules.WholeSeconds(Now + (kickoffIn ?? TimeSpan.FromDays(10)));
        var match = new Match
        {
            Id = Guid.CreateVersion7(),
            Slug = $"test-{Guid.NewGuid():N}",
            CompetitionId = competitionId,
            HomeTeamId = teamIds[0],
            AwayTeamId = teamIds[1],
            StadiumId = stadium.Id,
            LayoutKey = stadium.LayoutKey,
            LayoutVersion = stadium.LayoutVersion,
            SeatCount = stadium.SeatCount,
            KickoffAt = kickoffAt,
            SalesOpenAt = Now + (salesOpenIn ?? TimeSpan.FromDays(-5)),
            SalesCloseAt = salesCloseIn is { } close ? Now + close : kickoffAt.AddHours(-1),
            SalesPaused = paused,
            CreatedAt = Now,
        };
        foreach (var category in categories.Length > 0 ? categories : [1, 2, 3, 4])
        {
            match.Prices.Add(new MatchPrice { CategoryId = category, PriceMinor = Price / category });
        }

        await DbAsync(async db =>
        {
            db.Matches.Add(match);
            db.SeatRevisions.Add(new SeatRevision { MatchId = match.Id });
            await db.SaveChangesAsync();
        });
        return match.Id;
    }

    public async Task<ApiResponse> HoldAsync(TestClient customer, Guid matchId, params int[] seats) =>
        Show(customer, matchId, await customer.PutAsync($"matches/{matchId}/hold", new { seats }));

    /// <summary>Orders what the summary shows: the basket as it is now, or the last one seen when it is gone.</summary>
    public async Task<ApiResponse> PlaceAsync(TestClient customer, Guid matchId, string? requestId = null, object? contact = null)
    {
        Show(customer, matchId, await customer.GetAsync($"matches/{matchId}/hold"));
        return await PlaceAsync(
            customer, matchId, shown.GetValueOrDefault((customer, matchId)) ?? new Summary([1], 42_000), requestId, contact);
    }

    /// <summary>Orders these seats for this amount, whatever is in the basket by now.</summary>
    public Task<ApiResponse> PlaceAsync(
        TestClient customer, Guid matchId, Summary seen, string? requestId = null, object? contact = null) =>
        customer.PostAsync("ticket-orders", new
        {
            matchId,
            requestId = requestId ?? TestClient.NewRequestId(),
            seats = seen.Seats,
            totalMinor = seen.TotalMinor,
            contact = contact ?? Contact,
            acceptance = Acceptance,
        });

    private ApiResponse Show(TestClient customer, Guid matchId, ApiResponse answer)
    {
        if (answer.Status == 200)
        {
            shown[(customer, matchId)] = Summary.Of(answer.Read<TicketHold>());
        }

        return answer;
    }

    public Task<ApiResponse> PayAsync(TestClient customer, TicketOrderInfo order, string outcome = "succeed") =>
        customer.PostAsync($"payments/{order.Payment!.Id}/demo", new { outcome, requestId = TestClient.NewRequestId() });

    /// <summary>Holds the seats and orders them; the order awaits its payment.</summary>
    public async Task<TicketOrderInfo> OrderAsync(TestClient customer, Guid matchId, params int[] seats)
    {
        (await HoldAsync(customer, matchId, seats)).Expect(200);
        return (await PlaceAsync(customer, matchId)).Read<TicketOrderInfo>(201);
    }

    /// <summary>Holds, orders and pays.</summary>
    public async Task<TicketOrderInfo> BuyAsync(TestClient customer, Guid matchId, params int[] seats)
    {
        var order = await OrderAsync(customer, matchId, seats);
        (await PayAsync(customer, order)).Expect(200);
        return await FindAsync(customer, order.Id);
    }

    public async Task<TicketOrderInfo> FindAsync(TestClient customer, Guid orderId) =>
        (await customer.GetAsync($"ticket-orders/{orderId}")).Read<TicketOrderInfo>();

    public Task<ApiResponse> CancelAsync(TestClient customer, Guid orderId, string? requestId = null, string? reason = null) =>
        customer.PostAsync($"ticket-orders/{orderId}/cancel", new { requestId = requestId ?? TestClient.NewRequestId(), reason });

    public async Task<SeatView> SeatsAsync(TestClient reader, Guid matchId)
    {
        var state = (await reader.GetAsync($"matches/{matchId}/seats")).Read<SeatMapState>();
        return new SeatView(state, Convert.FromBase64String(state.Taken));
    }

    /// <summary>The claims that count at this moment, straight from the table.</summary>
    public Task<List<SeatClaim>> LiveClaimsAsync(Guid matchId)
    {
        var now = Now;
        return DbAsync(db => db.SeatClaims.AsNoTracking()
            .Where(claim => claim.MatchId == matchId && (claim.ExpiresAt == null || claim.ExpiresAt > now))
            .OrderBy(claim => claim.Seat).ToListAsync());
    }

    /// <summary>An instant as the API writes it: whole milliseconds.</summary>
    public static DateTimeOffset? Sent(DateTimeOffset? instant) =>
        instant is { } at ? new DateTimeOffset(at.UtcTicks - (at.UtcTicks % TimeSpan.TicksPerMillisecond), TimeSpan.Zero) : null;

    public Task<T> MatchRowAsync<T>(Guid matchId, System.Linq.Expressions.Expression<Func<Match, T>> select) =>
        DbAsync(db => db.Matches.Where(match => match.Id == matchId).Select(select).SingleAsync());
}

/// <summary>What a customer agrees to by pressing the button: the seats and the amount on it.</summary>
public sealed record Summary(int[] Seats, long TotalMinor)
{
    public static Summary Of(TicketHold hold) => new([.. hold.Seats.Select(line => line.Seat)], hold.Pricing.TotalMinor);

    public static Summary Of(TicketOrderInfo order) => new([.. order.Seats.Select(line => line.Seat)], order.Pricing.TotalMinor);
}

/// <summary>A seat map as a client reads it: least significant bit first.</summary>
public sealed record SeatView(SeatMapState State, byte[] Bits)
{
    public bool IsTaken(int seat) => (Bits[seat >> 3] & (1 << (seat & 7))) != 0;

    public int[] Taken() => [.. Enumerable.Range(0, State.SeatCount).Where(IsTaken)];
}
