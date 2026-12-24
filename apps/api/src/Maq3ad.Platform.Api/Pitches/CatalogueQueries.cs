using System.Linq.Expressions;
using Maq3ad.Platform.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>What the writers of areas, facilities and pitches share.</summary>
internal static class CatalogueQueries
{
    /// <summary>
    /// One member of staff adds to the catalogue at a time, so that two rows never get the same slug. Taken after
    /// the request is claimed. Bookings do not wait for it.
    /// </summary>
    public static Task LockCatalogueAsync(this PlatformDbContext db, CancellationToken cancellationToken) =>
        db.Database.ExecuteSqlAsync($"SELECT pg_advisory_xact_lock(hashtextextended('pitches:catalogue', 0))", cancellationToken);

    /// <summary>The slug, numbered when another row has it. Call it under <see cref="LockCatalogueAsync"/>.</summary>
    public static async Task<string> FreeSlugAsync<T>(
        this IQueryable<T> rows, Expression<Func<T, string>> slugOf, string slug, CancellationToken cancellationToken)
    {
        // A long slug is cut to make room for its number, so everything that begins alike counts.
        var start = slug[..Math.Min(slug.Length, CatalogueSlugs.MaxLength - 8)];
        var taken = await rows.Select(slugOf).Where(other => other.StartsWith(start)).ToListAsync(cancellationToken);
        return CatalogueSlugs.Free(slug, taken.ToHashSet());
    }

    /// <summary>The properties of a row that are different now, for the audit log. Texts in two languages count as one.</summary>
    public static IReadOnlyList<string> ChangedNames(this PlatformDbContext db, object row)
    {
        var entry = db.Entry(row);
        return
        [
            .. entry.ComplexProperties.Where(property => property.IsModified).Select(property => property.Metadata.Name),
            .. entry.Properties.Where(property => property.IsModified).Select(property => property.Metadata.Name),
        ];
    }
}
