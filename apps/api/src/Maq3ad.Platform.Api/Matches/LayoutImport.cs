using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Matches;

/// <summary>
/// Puts the layouts that come with the application (the <c>Layouts</c> folder next to it, the files the 3D
/// client is built from) into the database, byte for byte. What is there already is never touched, so it
/// runs with every <c>db migrate</c>; it also fills in the documents a migration cannot read.
/// </summary>
public sealed class LayoutImport(PlatformDbContext db, TimeProvider time)
{
    private static string Folder => Path.Combine(AppContext.BaseDirectory, "Layouts");

    /// <summary>How many layouts were missing.</summary>
    public async Task<int> RunAsync(CancellationToken cancellationToken)
    {
        var added = 0;
        foreach (var file in Directory.EnumerateFiles(Folder, "*.json").Order(StringComparer.Ordinal))
        {
            var layout = StadiumLayout.Parse(await File.ReadAllBytesAsync(file, cancellationToken));
            await db.InTransactionAsync(async token =>
            {
                added += await AddAsync(layout, token);
                return Result.Ok;
            }, cancellationToken);
        }

        return added;
    }

    private async Task<int> AddAsync(StadiumLayout layout, CancellationToken cancellationToken)
    {
        await db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO platform."StadiumLayoutVersions" ("Key", "Version", "SeatCount", "SellableSeats", "CreatedAt")
            VALUES ({layout.Key}, {layout.Version}, {layout.SeatCount}, {layout.SellableSeats}, {time.Now()})
            ON CONFLICT DO NOTHING
            """, cancellationToken);
        return await db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO platform."StadiumLayoutDocuments" ("Key", "Version", "Document")
            VALUES ({layout.Key}, {layout.Version}, {layout.Document.ToArray()})
            ON CONFLICT DO NOTHING
            """, cancellationToken);
    }
}
