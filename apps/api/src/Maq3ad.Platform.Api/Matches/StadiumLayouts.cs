using Maq3ad.Platform.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Npgsql;

namespace Maq3ad.Platform.Api.Matches;

/// <summary>
/// The stadium layouts, read from the database. A version never changes once it is stored, so the ones
/// in use are kept in memory without ever having to be checked again.
/// </summary>
public sealed class StadiumLayouts(NpgsqlDataSource database) : IDisposable
{
    /// <summary>Far more than are on sale at a time. The largest takes a few hundred kilobytes.</summary>
    private const int MaxKept = 64;

    private readonly MemoryCache _kept = new(new MemoryCacheOptions { SizeLimit = MaxKept });

    /// <summary>
    /// The layout a match was created with. Seats are stored by number, so a match whose layout
    /// version is gone cannot be shown or sold and must not be guessed at.
    /// </summary>
    /// <param name="db">
    /// Whose connection to read with. A request that is inside a transaction must not wait for a second
    /// connection: when all of them do that at the same time, nobody gets one.
    /// </param>
    /// <param name="key">The stadium's layout key.</param>
    /// <param name="version">The version of the layout.</param>
    /// <param name="cancellationToken">Cancels the call.</param>
    public async ValueTask<StadiumLayout> GetAsync(
        PlatformDbContext db, string key, string version, CancellationToken cancellationToken) =>
        await FindAsync(db, key, version, cancellationToken) ?? throw Missing(key, version);

    /// <summary>The same on a connection of its own, for readers without a <see cref="PlatformDbContext"/>.</summary>
    public async ValueTask<StadiumLayout> GetAsync(string key, string version, CancellationToken cancellationToken) =>
        await FindAsync(key, version, ReadAsync, cancellationToken) ?? throw Missing(key, version);

    /// <summary>Null when the stadium has no such version.</summary>
    public ValueTask<StadiumLayout?> FindAsync(
        PlatformDbContext db, string key, string version, CancellationToken cancellationToken) =>
        FindAsync(key, version, (_, _, token) => db.StadiumLayoutDocuments
            .Where(row => row.Key == key && row.Version == version)
            .Select(row => row.Document)
            .SingleOrDefaultAsync(token), cancellationToken);

    public void Dispose() => _kept.Dispose();

    private async ValueTask<StadiumLayout?> FindAsync(
        string key, string version, Func<string, string, CancellationToken, Task<byte[]?>> read, CancellationToken cancellationToken)
    {
        if (_kept.TryGetValue((key, version), out StadiumLayout? kept))
        {
            return kept;
        }

        if (await read(key, version, cancellationToken) is not { } document)
        {
            return null;
        }

        // Two readers may both get here the first time: they parse the same bytes, and one result is kept.
        return _kept.Set((key, version), StadiumLayout.Parse(document), new MemoryCacheEntryOptions { Size = 1 });
    }

    private async Task<byte[]?> ReadAsync(string key, string version, CancellationToken cancellationToken)
    {
        await using var command = database.CreateCommand(
            """SELECT "Document" FROM platform."StadiumLayoutDocuments" WHERE "Key" = $1 AND "Version" = $2""");
        command.Parameters.Add(new NpgsqlParameter<string> { TypedValue = key });
        command.Parameters.Add(new NpgsqlParameter<string> { TypedValue = version });
        return (byte[]?)await command.ExecuteScalarAsync(cancellationToken);
    }

    private static InvalidOperationException Missing(string key, string version) =>
        new($"The layout {key} {version} is not in the database. Run 'db migrate'.");
}
