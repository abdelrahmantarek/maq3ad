using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Errors;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Data;

/// <summary>
/// Makes create, pay and cancel calls idempotent. Claim the request first thing inside the
/// transaction that does the work:
/// <list type="bullet">
/// <item>a new id is claimed, and the claim is rolled back with the work if that fails;</item>
/// <item>a repeated id answers <see cref="RequestClaim.Replayed"/> with the subject of the first call;</item>
/// <item>a double click waits for the first call to finish, then replays it;</item>
/// <item>the same id with another payload is <c>request_mismatch</c>.</item>
/// </list>
/// </summary>
public interface IRequestLedger
{
    /// <param name="actorId">The customer or staff member; ids of different people never collide.</param>
    /// <param name="scope">The operation, e.g. <c>ticketOrder.create</c>.</param>
    /// <param name="requestId">As sent by the client.</param>
    /// <param name="fingerprint"><see cref="RequestIds.Fingerprint"/> of the payload.</param>
    /// <param name="subjectId">The row the call is about; for a create, the id the new row will get.</param>
    /// <param name="cancellationToken">Cancels the call.</param>
    Task<Result<RequestClaim>> ClaimAsync(
        Guid actorId, string scope, string? requestId, string fingerprint, Guid subjectId, CancellationToken cancellationToken);
}

/// <param name="Replayed">True when this intent was already carried out: load the subject and return it.</param>
/// <param name="SubjectId">The subject of the first call.</param>
public readonly record struct RequestClaim(bool Replayed, Guid SubjectId);

internal sealed class RequestLedger(PlatformDbContext db, TimeProvider time) : IRequestLedger
{
    public async Task<Result<RequestClaim>> ClaimAsync(
        Guid actorId, string scope, string? requestId, string fingerprint, Guid subjectId, CancellationToken cancellationToken)
    {
        if (db.Database.CurrentTransaction is null)
        {
            throw new InvalidOperationException("Claim a request inside the transaction that carries it out.");
        }

        if (!RequestIds.IsValid(requestId))
        {
            return InputChecks.Fail("requestId", FieldErrors.InvalidRequestId);
        }

        var now = time.Now();
        // The insert waits for a concurrent transaction that holds the same key, so a double click
        // is decided here and not by whichever call finishes its work first.
        var inserted = await db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO platform."ClaimedRequests" ("ActorId", "Scope", "RequestId", "Fingerprint", "SubjectId", "ClaimedAt")
            VALUES ({actorId}, {scope}, {requestId}, {fingerprint}, {subjectId}, {now})
            ON CONFLICT DO NOTHING
            """, cancellationToken);
        if (inserted == 1)
        {
            return new RequestClaim(false, subjectId);
        }

        var first = await db.ClaimedRequests.AsNoTracking().SingleAsync(
            row => row.ActorId == actorId && row.Scope == scope && row.RequestId == requestId, cancellationToken);
        return first.Fingerprint == fingerprint
            ? new RequestClaim(true, first.SubjectId)
            : CommonErrors.RequestMismatch;
    }
}
