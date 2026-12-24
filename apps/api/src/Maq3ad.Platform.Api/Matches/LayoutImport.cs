using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Matches;

/// <summary>
/// Puts the layouts that come with the application (the <c>Layouts</c> folder next to it, the files the 3D
/// client is built from) into the database, byte for byte. What is there already is never touched, so it
/// runs with every <c>db migrate</c>; it also fills in the documents a migration cannot read. A layout from the
/// panel's builder has what the builder needs to open it again in <c>&lt;key&gt;.design.json</c> next to it.
/// </summary>
public sealed class LayoutImport(PlatformDbContext db, TimeProvider time)
{
    private const string DesignSuffix = ".design.json";

    private static string Folder => Path.Combine(AppContext.BaseDirectory, "Layouts");

    /// <summary>How many layouts were missing.</summary>
    public async Task<int> RunAsync(CancellationToken cancellationToken)
    {
        var added = 0;
        foreach (var file in Directory.EnumerateFiles(Folder, "*.json")
            .Where(file => !file.EndsWith(DesignSuffix, StringComparison.Ordinal)).Order(StringComparer.Ordinal))
        {
            var designFile = Path.ChangeExtension(file, null) + DesignSuffix;
            var design = File.Exists(designFile) ? await File.ReadAllTextAsync(designFile, cancellationToken) : null;
            var layout = StadiumLayout.Parse(await File.ReadAllBytesAsync(file, cancellationToken));
            await db.InTransactionAsync(async token =>
            {
                added += await AddAsync(layout, design, token);
                return Result.Ok;
            }, cancellationToken);
        }

        return added;
    }

    private async Task<int> AddAsync(StadiumLayout layout, string? design, CancellationToken cancellationToken)
    {
        await db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO platform."StadiumLayoutVersions" ("Key", "Version", "SeatCount", "SellableSeats", "CreatedAt")
            VALUES ({layout.Key}, {layout.Version}, {layout.SeatCount}, {layout.SellableSeats}, {time.Now()})
            ON CONFLICT DO NOTHING
            """, cancellationToken);
        return await db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO platform."StadiumLayoutDocuments" ("Key", "Version", "Document", "Design")
            VALUES ({layout.Key}, {layout.Version}, {layout.Document.ToArray()}, {design}::jsonb)
            ON CONFLICT DO NOTHING
            """, cancellationToken);
    }
}
