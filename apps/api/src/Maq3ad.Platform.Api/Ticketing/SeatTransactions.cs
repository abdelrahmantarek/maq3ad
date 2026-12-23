using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;

namespace Maq3ad.Platform.Api.Ticketing;

public static class SeatTransactions
{
    private const int Attempts = 4;

    /// <summary>
    /// A transaction that changes seats. When PostgreSQL ends it to break a deadlock nothing was
    /// written, so it is simply run again.
    /// </summary>
    public static async Task<Result<T>> ChangeSeatsAsync<T>(
        this PlatformDbContext db, Func<CancellationToken, Task<Result<T>>> work, CancellationToken cancellationToken)
    {
        for (var attempt = 1; ; attempt++)
        {
            try
            {
                return await db.InTransactionAsync(work, cancellationToken);
            }
            catch (Exception exception)
                when (exception.IsTransient() && db.Database.CurrentTransaction is null && attempt < Attempts)
            {
                await Task.Delay(TimeSpan.FromMilliseconds(Random.Shared.Next(5, 25) * attempt), cancellationToken);
            }
        }
    }
}
