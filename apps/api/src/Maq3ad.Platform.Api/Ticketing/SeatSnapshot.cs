using Maq3ad.Platform.Api.Matches;

namespace Maq3ad.Platform.Api.Ticketing;

/// <summary>A claim that ends by itself: a held seat, or a seat of an order awaiting payment.</summary>
public readonly record struct TemporaryClaim(int Seat, Guid? UserId, bool Ordered, DateTimeOffset ExpiresAt);

/// <summary>A seat that is sold for good and whose owner is known.</summary>
public readonly record struct OwnedSeat(int Seat, Guid UserId);

/// <summary>
/// The seats of one match at one revision. It is built once per revision and shared by all readers;
/// what depends on the clock (claims running out) or on who is asking is worked out per call, so an
/// expired hold frees its seats at its deadline and not when somebody cleans up after it.
/// </summary>
public sealed class SeatSnapshot
{
    private readonly StadiumLayout _layout;
    private readonly SeatBitmap _permanent;
    private readonly Dictionary<int, int> _openByCategory;
    private readonly TemporaryClaim[] _temporary;
    private readonly Dictionary<Guid, int[]> _owned;

    public SeatSnapshot(
        StadiumLayout layout,
        long revision,
        IReadOnlySet<int> offeredCategories,
        IEnumerable<int> soldSeats,
        IEnumerable<TemporaryClaim> temporaryClaims,
        IEnumerable<OwnedSeat> ownedSeats,
        long revenueMinor = 0)
    {
        _layout = layout;
        Revision = revision;
        RevenueMinor = revenueMinor;
        _permanent = new SeatBitmap(layout.SeatCount);
        _openByCategory = layout.SeatsByCategory.Keys.ToDictionary(
            category => category,
            category => offeredCategories.Contains(category) ? layout.SeatsByCategory[category] : 0);

        for (var seat = 0; seat < layout.SeatCount; seat++)
        {
            if (!offeredCategories.Contains(layout.CategoryOf(seat)))
            {
                _permanent[seat] = true;
            }
        }

        foreach (var seat in soldSeats)
        {
            Sold++;
            if (!_permanent[seat])
            {
                _permanent[seat] = true;
                _openByCategory[layout.CategoryOf(seat)]--;
            }
        }

        _temporary = [.. temporaryClaims.Where(claim => !_permanent[claim.Seat]).OrderBy(claim => claim.ExpiresAt)];
        _owned = ownedSeats
            .GroupBy(owned => owned.UserId)
            .ToDictionary(group => group.Key, group => group.Select(owned => owned.Seat).Order().ToArray());
    }

    public long Revision { get; }

    public int SeatCount => _layout.SeatCount;

    public string LayoutVersion => _layout.Version;

    /// <summary>Seats that are sold for good.</summary>
    public int Sold { get; }

    /// <summary>What the sold seats brought in, fees included.</summary>
    public long RevenueMinor { get; }

    /// <summary>
    /// How many temporary claims have run out by now. Together with the revision it names the
    /// exact state a reader saw.
    /// </summary>
    public int ExpiredClaims(DateTimeOffset now)
    {
        var expired = 0;
        while (expired < _temporary.Length && _temporary[expired].ExpiresAt <= now)
        {
            expired++;
        }

        return expired;
    }

    /// <summary>Seats in baskets and in orders awaiting payment.</summary>
    public int Held(DateTimeOffset now) => Live(now).Length;

    public int SeatsLeft(DateTimeOffset now) => _openByCategory.Values.Sum() - Live(now).Length;

    public IReadOnlyDictionary<int, int> SeatsLeftByCategory(DateTimeOffset now)
    {
        var left = new Dictionary<int, int>(_openByCategory);
        foreach (var claim in Live(now))
        {
            left[_layout.CategoryOf(claim.Seat)]--;
        }

        return left;
    }

    /// <summary>The seats the reader cannot take. Seats in the reader's own hold stay open to them.</summary>
    public SeatBitmap Taken(DateTimeOffset now, Guid? readerId)
    {
        var taken = _permanent.Copy();
        foreach (var claim in Live(now))
        {
            if (claim.Ordered || readerId is null || claim.UserId != readerId)
            {
                taken[claim.Seat] = true;
            }
        }

        return taken;
    }

    public (int[] Seats, DateTimeOffset? ExpiresAt) HeldBy(Guid readerId, DateTimeOffset now)
    {
        var held = Live(now).ToArray().Where(claim => !claim.Ordered && claim.UserId == readerId).ToArray();
        return held.Length == 0
            ? ([], null)
            : (held.Select(claim => claim.Seat).Order().ToArray(), held[0].ExpiresAt);
    }

    /// <summary>Seats in the reader's orders, paid or still within their payment deadline.</summary>
    public int[] BookedBy(Guid readerId, DateTimeOffset now)
    {
        var unpaid = Live(now).ToArray().Where(claim => claim.Ordered && claim.UserId == readerId).Select(claim => claim.Seat);
        return [.. _owned.GetValueOrDefault(readerId, []).Concat(unpaid).Order()];
    }

    private ReadOnlySpan<TemporaryClaim> Live(DateTimeOffset now) => _temporary.AsSpan(ExpiredClaims(now));
}
