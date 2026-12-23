using Maq3ad.Platform.Api.Common;

namespace Maq3ad.Platform.Api.Ticketing;

/// <summary>The seat map of a match as one reader sees it now.</summary>
public sealed class SeatMapService(SeatMaps seatMaps, TimeProvider time)
{
    public async Task<SeatMapView?> FindAsync(Guid matchId, Guid? readerId, CancellationToken cancellationToken) =>
        await seatMaps.FindAsync(matchId, cancellationToken) is { } snapshot
            ? new SeatMapView(matchId, snapshot, readerId, time.Now())
            : null;
}

public sealed class SeatMapView(Guid matchId, SeatSnapshot snapshot, Guid? readerId, DateTimeOffset now)
{
    /// <summary>
    /// Everything the answer depends on: the revision, how many claims have run out since, and who
    /// is asking.
    /// </summary>
    public string Version { get; } = $"{snapshot.Revision}-{snapshot.ExpiredClaims(now)}-{readerId?.ToString("N") ?? "public"}";

    public SeatMapState ToState()
    {
        var mine = MySeats.None;
        if (readerId is { } id)
        {
            var (held, expiresAt) = snapshot.HeldBy(id, now);
            mine = new MySeats(held, expiresAt, snapshot.BookedBy(id, now));
        }

        return new SeatMapState(
            matchId, snapshot.LayoutVersion, snapshot.SeatCount, snapshot.Revision, snapshot.Taken(now, readerId).ToBase64(), mine, now);
    }
}
