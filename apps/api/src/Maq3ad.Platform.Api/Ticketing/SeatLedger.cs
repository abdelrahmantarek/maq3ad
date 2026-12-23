using Maq3ad.Platform.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Ticketing;

/// <summary>A seat to claim, at the price the customer is shown.</summary>
public readonly record struct WantedSeat(int Seat, int CategoryId, long PriceMinor, long FeeMinor);

/// <summary>
/// The only place that writes seat claims. Each method is one atomic statement and has to run
/// inside the caller's transaction, which ends with <see cref="TouchAsync"/>.
/// <para>
/// Locks are always taken in this order: basket, match, orders, claims by seat number, revision.
/// Two transactions can therefore wait for each other only in rare corners, which PostgreSQL
/// resolves by failing one of them; <see cref="SeatTransactions"/> runs that one again.
/// </para>
/// </summary>
public sealed class SeatLedger(PlatformDbContext db)
{
    /// <summary>
    /// Serialises what one customer does with one match, so that the seat limit and the single
    /// deadline hold when they use two tabs at once. Other customers are not affected.
    /// </summary>
    public Task LockBasketAsync(Guid matchId, Guid userId, CancellationToken cancellationToken)
    {
        var key = $"basket:{matchId:N}:{userId:N}";
        return db.Database.ExecuteSqlAsync($"SELECT pg_advisory_xact_lock(hashtextextended({key}, 0))", cancellationToken);
    }

    /// <summary>
    /// Keeps staff from rescheduling or cancelling the match until this transaction ends. Customers
    /// share the lock with each other.
    /// </summary>
    public Task LockMatchAsync(Guid matchId, CancellationToken cancellationToken) =>
        db.Database.ExecuteSqlAsync(
            $"""SELECT 1 FROM platform."Matches" WHERE "Id" = {matchId} FOR SHARE""", cancellationToken);

    /// <summary>Seats the customer has in unpaid and confirmed orders of the match.</summary>
    public Task<int> CountOrderedAsync(Guid matchId, Guid userId, DateTimeOffset now, CancellationToken cancellationToken) =>
        db.SeatClaims.CountAsync(
            claim => claim.MatchId == matchId && claim.UserId == userId && claim.OrderId != null
                && (claim.ExpiresAt == null || claim.ExpiresAt > now),
            cancellationToken);

    /// <summary>
    /// Claims the seats that are free or whose claim has run out, and returns the ones it got. The
    /// primary key decides between two customers; the condition is checked on the row as it is
    /// after waiting for whoever was changing it.
    /// </summary>
    public async Task<HashSet<int>> ClaimAsync(
        Guid matchId, Guid userId, IReadOnlyCollection<WantedSeat> seats, DateTimeOffset expiresAt, DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        var numbers = seats.Select(seat => seat.Seat).ToArray();
        await db.Database.ExecuteSqlAsync(
            $"""
            SELECT 1 FROM platform."SeatClaims"
            WHERE "MatchId" = {matchId} AND ("Seat" = ANY ({numbers}) OR ("UserId" = {userId} AND "OrderId" IS NULL))
            ORDER BY "Seat" FOR UPDATE
            """, cancellationToken);
        var claimed = await db.Database.SqlQuery<int>(
            $"""
            INSERT INTO platform."SeatClaims" AS claim
                ("MatchId", "Seat", "CategoryId", "UserId", "OrderId", "ExpiresAt", "PriceMinor", "FeeMinor", "ClaimedAt")
            SELECT {matchId}, wanted.seat, wanted.category, {userId}, NULL, {expiresAt}, wanted.price, wanted.fee, {now}
            FROM unnest({numbers}, {seats.Select(seat => seat.CategoryId).ToArray()},
                        {seats.Select(seat => seat.PriceMinor).ToArray()}, {seats.Select(seat => seat.FeeMinor).ToArray()})
                 AS wanted (seat, category, price, fee)
            ORDER BY wanted.seat
            ON CONFLICT ("MatchId", "Seat") DO UPDATE
                SET "CategoryId" = excluded."CategoryId", "UserId" = excluded."UserId", "OrderId" = NULL,
                    "ExpiresAt" = excluded."ExpiresAt", "PriceMinor" = excluded."PriceMinor",
                    "FeeMinor" = excluded."FeeMinor", "ClaimedAt" = excluded."ClaimedAt"
                WHERE claim."ExpiresAt" <= {now}
            RETURNING claim."Seat" AS "Value"
            """).ToListAsync(cancellationToken);
        return [.. claimed];
    }

    /// <summary>Drops the customer's held seats of a match, except the ones to keep.</summary>
    public Task<int> ReleaseHeldAsync(Guid matchId, Guid userId, int[] keep, CancellationToken cancellationToken) =>
        db.Database.ExecuteSqlAsync(
            $"""
            DELETE FROM platform."SeatClaims"
            WHERE "MatchId" = {matchId} AND "UserId" = {userId} AND "OrderId" IS NULL AND "ExpiresAt" IS NOT NULL
              AND "Seat" <> ALL ({keep})
            """, cancellationToken);

    /// <summary>
    /// Gives everything a guest has of a match to a member. When both have a basket the guest's is the
    /// one being filled at this moment, so it replaces the member's.
    /// </summary>
    public async Task MoveToMemberAsync(
        Guid matchId, Guid guestId, Guid memberId, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var hasBasket = await db.SeatHolds.AnyAsync(
            hold => hold.MatchId == matchId && hold.UserId == guestId && hold.ExpiresAt > now, cancellationToken);
        var replaced = hasBasket ? memberId : guestId;
        await ReleaseHeldAsync(matchId, replaced, keep: [], cancellationToken);
        await db.SeatHolds.Where(hold => hold.MatchId == matchId && hold.UserId == replaced).ExecuteDeleteAsync(cancellationToken);
        await db.Database.ExecuteSqlAsync(
            $"""UPDATE platform."SeatHolds" SET "UserId" = {memberId} WHERE "MatchId" = {matchId} AND "UserId" = {guestId}""",
            cancellationToken);
        await db.Database.ExecuteSqlAsync(
            $"""UPDATE platform."SeatClaims" SET "UserId" = {memberId} WHERE "MatchId" = {matchId} AND "UserId" = {guestId}""",
            cancellationToken);
    }

    /// <summary>Turns the customer's live hold into the seats of an unpaid order. Returns how many moved.</summary>
    public Task<int> MoveToOrderAsync(
        Guid matchId, Guid userId, Guid orderId, DateTimeOffset paymentDueAt, DateTimeOffset now, CancellationToken cancellationToken) =>
        db.Database.ExecuteSqlAsync(
            $"""
            UPDATE platform."SeatClaims" SET "OrderId" = {orderId}, "ExpiresAt" = {paymentDueAt}
            WHERE "MatchId" = {matchId} AND "UserId" = {userId} AND "OrderId" IS NULL AND "ExpiresAt" > {now}
            """, cancellationToken);

    /// <summary>Makes the seats of a paid order permanent. Returns how many it still had.</summary>
    public Task<int> SellAsync(Guid orderId, DateTimeOffset now, CancellationToken cancellationToken) =>
        db.Database.ExecuteSqlAsync(
            $"""
            UPDATE platform."SeatClaims" SET "ExpiresAt" = NULL, "ClaimedAt" = {now}
            WHERE "OrderId" = {orderId} AND "ExpiresAt" IS NOT NULL
            """, cancellationToken);

    public Task<int> ReleaseOrderAsync(Guid orderId, CancellationToken cancellationToken) =>
        db.Database.ExecuteSqlAsync(
            $"""DELETE FROM platform."SeatClaims" WHERE "OrderId" = {orderId}""", cancellationToken);

    /// <summary>
    /// Removes held seats whose deadline has passed. Rows somebody is taking over right now are
    /// skipped: they are being used.
    /// </summary>
    public Task<int> ReleaseExpiredHoldsAsync(Guid matchId, DateTimeOffset now, CancellationToken cancellationToken) =>
        db.Database.ExecuteSqlAsync(
            $"""
            DELETE FROM platform."SeatClaims" claim
            USING (SELECT "Seat" FROM platform."SeatClaims"
                   WHERE "MatchId" = {matchId} AND "OrderId" IS NULL AND "ExpiresAt" <= {now}
                   ORDER BY "Seat" FOR UPDATE SKIP LOCKED) due
            WHERE claim."MatchId" = {matchId} AND claim."Seat" = due."Seat"
            """, cancellationToken);

    /// <summary>Frees every seat of a cancelled match.</summary>
    public Task<int> ReleaseMatchAsync(Guid matchId, CancellationToken cancellationToken) =>
        db.Database.ExecuteSqlAsync(
            $"""DELETE FROM platform."SeatClaims" WHERE "MatchId" = {matchId}""", cancellationToken);

    /// <summary>
    /// Announces that the seats of a match changed. Always the last statement: it takes the row all
    /// writers of the match share and keeps it until the commit, so revisions follow commit order.
    /// </summary>
    public Task TouchAsync(Guid matchId, CancellationToken cancellationToken) =>
        db.Database.ExecuteSqlAsync(
            $"""UPDATE platform."SeatRevisions" SET "Revision" = "Revision" + 1 WHERE "MatchId" = {matchId}""", cancellationToken);
}
