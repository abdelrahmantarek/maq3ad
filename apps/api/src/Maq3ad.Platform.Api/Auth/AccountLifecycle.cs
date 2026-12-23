using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Auth;

/// <summary>What erasing an account would do now (the contract's deletion preview).</summary>
public sealed record ErasurePreview(IReadOnlyList<ErasurePreviewItem> Items, long TotalRefundMinor, string Currency);

/// <summary>
/// Export, erasure and merging of whole accounts, across every <see cref="IAccountDataSource"/>.
/// The customer's own requests, the staff panel and the retention job all go through here, so they
/// cannot differ in what they cover.
/// </summary>
public sealed class AccountLifecycle(
    PlatformDbContext db, IEnumerable<IAccountDataSource> sources, TimeProvider time)
{
    /// <summary>
    /// Everything stored about a customer, one property per source. <c>not_found</c> for staff and for
    /// accounts that were erased already.
    /// </summary>
    public async Task<Result<IReadOnlyDictionary<string, object?>>> ExportAsync(
        Guid userId, string channel, CancellationToken cancellationToken)
    {
        if (!await Customers(userId).AnyAsync(cancellationToken))
        {
            return CommonErrors.NotFound;
        }

        var export = new Dictionary<string, object?> { ["exportedAt"] = time.Now() };
        foreach (var source in sources)
        {
            export[source.Section] = await source.ExportAsync(userId, cancellationToken);
        }

        Note(DataRequestKinds.Export, channel);
        await db.SaveChangesAsync(cancellationToken);
        return export;
    }

    public async Task<ErasurePreview> PreviewErasureAsync(Guid userId, CancellationToken cancellationToken)
    {
        var items = new List<ErasurePreviewItem>();
        foreach (var source in sources)
        {
            items.AddRange(await source.PreviewErasureAsync(userId, cancellationToken));
        }

        return new ErasurePreview(
            [.. items.OrderBy(item => item.StartsAt)], items.Sum(item => item.RefundMinor), Money.Currency);
    }

    /// <summary>
    /// Erases the identity of a customer from every table, cancels upcoming bookings and ends all
    /// sessions, in one transaction. The bookings stay without a person. <c>not_found</c> when there is
    /// no such customer or the account was erased before.
    /// </summary>
    public Task<Result> EraseAsync(Guid userId, string channel, CancellationToken cancellationToken) =>
        db.InTransactionAsync(async token =>
        {
            var found = await db.Users
                .FromSql($"""SELECT * FROM platform."Users" WHERE "Id" = {userId} FOR UPDATE""")
                .AsNoTracking()
                .SingleOrDefaultAsync(token);
            if (found is not { IsCustomer: true, ErasedAt: null })
            {
                return CommonErrors.NotFound;
            }

            var erasure = new Erasure(userId, channel, time.Now());
            // The account itself goes last: the domains may still need it while they cancel bookings.
            foreach (var source in sources.OrderBy(source => source is AccountRecords))
            {
                await source.EraseAsync(erasure, token);
            }

            Note(DataRequestKinds.Erasure, channel);
            await db.SaveChangesAsync(token);
            return Result.Ok;
        }, cancellationToken);

    /// <summary>
    /// Gives a guest's bookings to a member and closes the guest account. Joins the caller's
    /// transaction. Does nothing unless the first is an open guest account and the second a member.
    /// </summary>
    public Task<Result> MergeAsync(Guid guestId, Guid memberId, CancellationToken cancellationToken) =>
        db.InTransactionAsync(async token =>
        {
            var kinds = await db.Users.AsNoTracking()
                .Where(user => (user.Id == guestId || user.Id == memberId) && user.ErasedAt == null && user.MergedIntoId == null)
                .ToDictionaryAsync(user => user.Id, user => user.Kind, token);
            if (kinds.GetValueOrDefault(guestId) != UserKinds.Guest || kinds.GetValueOrDefault(memberId) != UserKinds.Member)
            {
                return Result.Ok;
            }

            foreach (var source in sources.OrderBy(source => source is AccountRecords))
            {
                await source.MergeAsync(guestId, memberId, token);
            }

            return Result.Ok;
        }, cancellationToken);

    /// <summary>Applies the retention cut-offs in every domain (AC-5); returns how many bookings changed.</summary>
    public async Task<int> EraseStaleAsync(StaleCutoffs cutoffs, CancellationToken cancellationToken)
    {
        var changed = 0;
        foreach (var source in sources)
        {
            changed += await source.EraseStaleAsync(cutoffs, cancellationToken);
        }

        return changed;
    }

    private IQueryable<AppUser> Customers(Guid userId) => db.Users.Where(user =>
        user.Id == userId && user.ErasedAt == null && (user.Kind == UserKinds.Guest || user.Kind == UserKinds.Member));

    /// <summary>Notes, without saying whose it was, that a data right was exercised (AC-7). Saved with the change.</summary>
    internal void Note(string kind, string channel) => db.DataRequests.Add(new DataRequest
    {
        Id = Guid.CreateVersion7(time.Now()),
        Kind = kind,
        Channel = channel,
        Outcome = "done",
        At = time.Now(),
    });
}
