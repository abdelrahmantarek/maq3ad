using System.Collections.Concurrent;
using Maq3ad.Platform.Api.Matches;
using Npgsql;

namespace Maq3ad.Platform.Api.Ticketing;

/// <summary>
/// The current <see cref="SeatSnapshot"/> of each match. Every read asks the database for the
/// match's revision, a lookup by primary key, and only reads the claims again when it has moved on.
/// Readers of the same match share one reload.
/// </summary>
/// <remarks>
/// Uses its own connections, so it sees committed data only: read seats after the transaction that
/// changes them, not inside it.
/// </remarks>
public sealed class SeatMaps(NpgsqlDataSource database, StadiumLayouts layouts)
{
    // One statement, hence one snapshot of the database: the claims belong to the revision.
    private const string LoadSql = """
        SELECT revision."Revision", match."LayoutKey", match."LayoutVersion",
               ARRAY(SELECT price."CategoryId" FROM platform."MatchPrices" price WHERE price."MatchId" = match."Id"),
               ARRAY(SELECT claim."Seat" FROM platform."SeatClaims" claim
                     WHERE claim."MatchId" = match."Id" AND claim."ExpiresAt" IS NULL),
               owned.seats, owned.users, pending.seats, pending.users, pending.ordered, pending.expires,
               (SELECT coalesce(sum(claim."PriceMinor" + claim."FeeMinor"), 0)::bigint FROM platform."SeatClaims" claim
                WHERE claim."MatchId" = match."Id" AND claim."ExpiresAt" IS NULL)
        FROM platform."SeatRevisions" revision
        JOIN platform."Matches" match ON match."Id" = revision."MatchId"
        CROSS JOIN LATERAL (
            SELECT coalesce(array_agg(claim."Seat" ORDER BY claim."Seat"), '{}') AS seats,
                   coalesce(array_agg(claim."UserId" ORDER BY claim."Seat"), '{}') AS users
            FROM platform."SeatClaims" claim
            WHERE claim."MatchId" = match."Id" AND claim."UserId" IS NOT NULL AND claim."ExpiresAt" IS NULL) owned
        CROSS JOIN LATERAL (
            SELECT coalesce(array_agg(claim."Seat" ORDER BY claim."Seat"), '{}') AS seats,
                   coalesce(array_agg(claim."UserId" ORDER BY claim."Seat"), '{}') AS users,
                   coalesce(array_agg(claim."OrderId" IS NOT NULL ORDER BY claim."Seat"), '{}') AS ordered,
                   coalesce(array_agg(claim."ExpiresAt" ORDER BY claim."Seat"), '{}') AS expires
            FROM platform."SeatClaims" claim
            WHERE claim."MatchId" = match."Id" AND claim."UserId" IS NOT NULL AND claim."ExpiresAt" IS NOT NULL) pending
        WHERE revision."MatchId" = $1
        """;

    private readonly ConcurrentDictionary<Guid, Entry> _entries = new();

    public async Task<SeatSnapshot?> FindAsync(Guid matchId, CancellationToken cancellationToken) =>
        (await GetAsync([matchId], cancellationToken)).GetValueOrDefault(matchId);

    public async Task<IReadOnlyDictionary<Guid, SeatSnapshot>> GetAsync(
        IReadOnlyCollection<Guid> matchIds, CancellationToken cancellationToken)
    {
        var snapshots = new Dictionary<Guid, SeatSnapshot>(matchIds.Count);
        if (matchIds.Count == 0)
        {
            return snapshots;
        }

        foreach (var (matchId, revision) in await RevisionsAsync(matchIds, cancellationToken))
        {
            var entry = _entries.GetOrAdd(matchId, _ => new Entry());
            snapshots[matchId] = entry.Current is { } current && current.Revision >= revision
                ? current
                : await ReloadAsync(matchId, entry, revision, cancellationToken);
        }

        return snapshots;
    }

    private async Task<List<(Guid MatchId, long Revision)>> RevisionsAsync(
        IReadOnlyCollection<Guid> matchIds, CancellationToken cancellationToken)
    {
        await using var command = database.CreateCommand(
            """SELECT "MatchId", "Revision" FROM platform."SeatRevisions" WHERE "MatchId" = ANY ($1)""");
        command.Parameters.Add(new NpgsqlParameter<Guid[]> { TypedValue = [.. matchIds] });
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        var revisions = new List<(Guid, long)>(matchIds.Count);
        while (await reader.ReadAsync(cancellationToken))
        {
            revisions.Add((reader.GetGuid(0), reader.GetInt64(1)));
        }

        return revisions;
    }

    private async Task<SeatSnapshot> ReloadAsync(Guid matchId, Entry entry, long revision, CancellationToken cancellationToken)
    {
        await entry.Loading.WaitAsync(cancellationToken);
        try
        {
            // Whoever waited here gets what the reader before them loaded, if it is new enough.
            if (entry.Current is { } current && current.Revision >= revision)
            {
                return current;
            }

            return entry.Current = await LoadAsync(matchId, cancellationToken);
        }
        finally
        {
            entry.Loading.Release();
        }
    }

    private async Task<SeatSnapshot> LoadAsync(Guid matchId, CancellationToken cancellationToken)
    {
        var claims = await ReadClaimsAsync(matchId, cancellationToken);
        return claims.On(await layouts.GetAsync(claims.LayoutKey, claims.LayoutVersion, cancellationToken));
    }

    private async Task<LoadedClaims> ReadClaimsAsync(Guid matchId, CancellationToken cancellationToken)
    {
        await using var command = database.CreateCommand(LoadSql);
        command.Parameters.Add(new NpgsqlParameter<Guid> { TypedValue = matchId });
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        if (!await reader.ReadAsync(cancellationToken))
        {
            throw new InvalidOperationException($"Match {matchId} lost its seat revision.");
        }

        var ownedSeats = reader.GetFieldValue<int[]>(5);
        var ownedUsers = reader.GetFieldValue<Guid[]>(6);
        var pendingSeats = reader.GetFieldValue<int[]>(7);
        var pendingUsers = reader.GetFieldValue<Guid[]>(8);
        var pendingOrdered = reader.GetFieldValue<bool[]>(9);
        var pendingExpires = reader.GetFieldValue<DateTime[]>(10);
        return new LoadedClaims(
            reader.GetInt64(0),
            reader.GetString(1),
            reader.GetString(2),
            reader.GetFieldValue<int[]>(3).ToHashSet(),
            reader.GetFieldValue<int[]>(4),
            [.. pendingSeats.Select((seat, i) => new TemporaryClaim(
                seat, pendingUsers[i], pendingOrdered[i], new DateTimeOffset(pendingExpires[i], TimeSpan.Zero)))],
            [.. ownedSeats.Select((seat, i) => new OwnedSeat(seat, ownedUsers[i]))],
            reader.GetInt64(11));
    }

    /// <summary>What <see cref="LoadSql"/> found, before the connection is given back and the layout looked up.</summary>
    private sealed record LoadedClaims(
        long Revision, string LayoutKey, string LayoutVersion, IReadOnlySet<int> OfferedCategories, int[] SoldSeats,
        TemporaryClaim[] Temporary, OwnedSeat[] Owned, long RevenueMinor)
    {
        public SeatSnapshot On(StadiumLayout layout) =>
            new(layout, Revision, OfferedCategories, SoldSeats, Temporary, Owned, RevenueMinor);
    }

    private sealed class Entry
    {
        private SeatSnapshot? _current;

        public SemaphoreSlim Loading { get; } = new(1, 1);

        public SeatSnapshot? Current
        {
            get => Volatile.Read(ref _current);
            set => Volatile.Write(ref _current, value);
        }
    }
}
