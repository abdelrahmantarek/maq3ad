using Maq3ad.Platform.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Matches;

internal static class ProgrammeLock
{
    /// <summary>
    /// Only one member of staff plans or moves a match or changes a stadium at a time, until the end of the
    /// transaction. So two of them cannot give the same evening or the same address to two matches, and a match
    /// is never planned on a layout that is being replaced.
    /// </summary>
    public static Task LockProgrammeAsync(this PlatformDbContext db, CancellationToken cancellationToken) =>
        db.Database.ExecuteSqlAsync($"SELECT pg_advisory_xact_lock(hashtextextended('matches:programme', 0))", cancellationToken);
}
