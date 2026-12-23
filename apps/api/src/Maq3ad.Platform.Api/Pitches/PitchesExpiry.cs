using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>Writes down what the clock has decided: unpaid bookings expire, played ones are completed.</summary>
internal sealed class PitchesExpiry(PlatformDbContext db, PitchSettlement settlement) : IExpiring
{
    /// <summary>More than this at once waits for the next run.</summary>
    private const int BatchSize = 500;

    public async Task<int> ExpireAsync(DateTimeOffset now, CancellationToken cancellationToken)
    {
        var due = await db.PitchBookings.AsNoTracking()
            .Where(row => (row.Status == PitchBookingStatus.Held && row.HoldExpiresAt <= now)
                || (row.Status == PitchBookingStatus.PendingPayment && row.PaymentDueAt <= now)
                || (row.Status == PitchBookingStatus.Confirmed && row.EndsAt <= now))
            .OrderBy(row => row.EndsAt)
            .Select(row => row.Id)
            .Take(BatchSize)
            .ToListAsync(cancellationToken);
        var written = 0;
        foreach (var id in due)
        {
            var settled = await db.InTransactionAsync<bool>(
                async token => await settlement.SettleAsync(id, token), cancellationToken);
            db.ChangeTracker.Clear();
            written += !settled.Failed && settled.Value ? 1 : 0;
        }

        return written;
    }
}
