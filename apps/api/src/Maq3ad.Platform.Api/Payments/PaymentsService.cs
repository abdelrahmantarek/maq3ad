using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Payments;

/// <summary>
/// The payments of orders and bookings. The domains call the methods that change something from
/// inside the transaction that changes their own row, after locking it.
/// </summary>
public sealed class PaymentsService(PlatformDbContext db, TimeProvider time)
{
    /// <summary>Opens a payment that must succeed before <paramref name="dueAt"/>.</summary>
    public Task<Payment> OpenAsync(
        string subjectKind, Guid subjectId, Guid customerId, long amountMinor, DateTimeOffset dueAt, CancellationToken cancellationToken) =>
        AddAsync(new Payment
        {
            Id = Guid.CreateVersion7(time.Now()),
            Provider = PaymentProviders.Demo,
            SubjectKind = subjectKind,
            SubjectId = subjectId,
            CustomerId = customerId,
            Status = PaymentStatuses.Pending,
            AmountMinor = amountMinor,
            DueAt = dueAt,
            CreatedAt = time.Now(),
        }, cancellationToken);

    /// <summary>Records money that was taken at the desk.</summary>
    public Task<Payment> RecordOnSiteAsync(
        string subjectKind, Guid subjectId, Guid? customerId, long amountMinor, CancellationToken cancellationToken) =>
        AddAsync(new Payment
        {
            Id = Guid.CreateVersion7(time.Now()),
            Provider = PaymentProviders.OnSite,
            SubjectKind = subjectKind,
            SubjectId = subjectId,
            CustomerId = customerId,
            Status = PaymentStatuses.Succeeded,
            AmountMinor = amountMinor,
            Attempts = 1,
            CreatedAt = time.Now(),
            SucceededAt = time.Now(),
        }, cancellationToken);

    /// <summary>
    /// Settles the payment of a subject that was cancelled or expired: a paid one is refunded in full,
    /// fee included (AC-8), a pending one is cancelled. Returns the refunded amount, or null when
    /// nothing had been paid. Safe to call twice.
    /// </summary>
    public async Task<long?> CloseAsync(string subjectKind, Guid subjectId, CancellationToken cancellationToken)
    {
        RequireTransaction();
        var now = time.Now();
        // Two conditional updates rather than read-then-write: a decline that is being counted at
        // this very moment must not make the cancellation fail.
        var refunded = await Of(subjectKind, subjectId).Where(row => row.Status == PaymentStatuses.Succeeded)
            .ExecuteUpdateAsync(set => set
                .SetProperty(row => row.Status, PaymentStatuses.Refunded)
                .SetProperty(row => row.RefundedAt, now)
                .SetProperty(row => row.Version, row => row.Version + 1), cancellationToken);
        if (refunded == 1)
        {
            return await Of(subjectKind, subjectId)
                .Where(row => row.Status == PaymentStatuses.Refunded)
                .OrderByDescending(row => row.RefundedAt)
                .Select(row => row.AmountMinor)
                .FirstAsync(cancellationToken);
        }

        await Of(subjectKind, subjectId).Where(row => row.Status == PaymentStatuses.Pending)
            .ExecuteUpdateAsync(set => set
                .SetProperty(row => row.Status, PaymentStatuses.Cancelled)
                .SetProperty(row => row.CancelledAt, now)
                .SetProperty(row => row.Version, row => row.Version + 1), cancellationToken);
        return null;
    }

    /// <summary>The latest payment of a subject, or null.</summary>
    public async Task<PaymentInfo?> FindAsync(string subjectKind, Guid subjectId, CancellationToken cancellationToken) =>
        (await FindAsync(subjectKind, [subjectId], cancellationToken)).GetValueOrDefault(subjectId);

    /// <summary>The latest payment of each subject; use it for lists.</summary>
    public async Task<IReadOnlyDictionary<Guid, PaymentInfo>> FindAsync(
        string subjectKind, IReadOnlyCollection<Guid> subjectIds, CancellationToken cancellationToken)
    {
        if (subjectIds.Count == 0)
        {
            return new Dictionary<Guid, PaymentInfo>();
        }

        var payments = await db.Payments.AsNoTracking()
            .Where(row => row.SubjectKind == subjectKind && subjectIds.Contains(row.SubjectId))
            .ToListAsync(cancellationToken);
        return payments.GroupBy(row => row.SubjectId).ToDictionary(
            group => group.Key, group => group.OrderBy(row => row.CreatedAt).ThenBy(row => row.Id).Last().ToInfo());
    }

    private async Task<Payment> AddAsync(Payment payment, CancellationToken cancellationToken)
    {
        RequireTransaction();
        db.Payments.Add(payment);
        await db.SaveChangesAsync(cancellationToken);
        return payment;
    }

    private IQueryable<Payment> Of(string subjectKind, Guid subjectId) =>
        db.Payments.Where(row => row.SubjectKind == subjectKind && row.SubjectId == subjectId);

    private void RequireTransaction()
    {
        if (db.Database.CurrentTransaction is null)
        {
            throw new InvalidOperationException("Change a payment inside the transaction that changes what it pays for.");
        }
    }
}
