namespace Maq3ad.Platform.Api.Common;

/// <summary>
/// Something with a deadline: seat holds, unpaid orders, bookings that are over. The expiry worker
/// calls every registered (scoped) implementation about every 15 seconds, each in its own scope.
/// </summary>
/// <remarks>
/// Expiry only tidies up. A deadline counts from the moment it passes, so reads and writes must
/// compare it with the clock themselves and never rely on the worker having run. Use conditional
/// updates: another instance, or the customer paying at the last second, may be faster.
/// </remarks>
public interface IExpiring
{
    /// <summary>Releases what is due at <paramref name="now"/> in transactions of its own; returns how many.</summary>
    Task<int> ExpireAsync(DateTimeOffset now, CancellationToken cancellationToken);
}
