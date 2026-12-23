using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Schedule;

/// <summary>A customer's private calendar subscription. One at a time; only the hash of the link is stored.</summary>
public sealed class CalendarFeed
{
    public required Guid UserId { get; init; }

    public required byte[] TokenHash { get; set; }

    public required DateTimeOffset CreatedAt { get; set; }
}

/// <summary>Creates, rotates and revokes subscription links.</summary>
public sealed class CalendarFeeds(PlatformDbContext db, TimeProvider time)
{
    public async Task<DateTimeOffset?> CreatedAtAsync(Guid userId, CancellationToken cancellationToken) =>
        await db.CalendarFeeds.Where(feed => feed.UserId == userId)
            .Select(feed => (DateTimeOffset?)feed.CreatedAt).SingleOrDefaultAsync(cancellationToken);

    /// <summary>Makes a new link and returns its secret; an earlier link stops working at once.</summary>
    public async Task<string> RotateAsync(Guid userId, CancellationToken cancellationToken)
    {
        var token = Tokens.New();
        await db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO platform."CalendarFeeds" ("UserId", "TokenHash", "CreatedAt")
            VALUES ({userId}, {Tokens.Hash(token)}, {time.Now()})
            ON CONFLICT ("UserId") DO UPDATE SET "TokenHash" = excluded."TokenHash", "CreatedAt" = excluded."CreatedAt"
            """, cancellationToken);
        return token;
    }

    /// <summary>The customer behind a link, or null when it was revoked, rotated or never existed.</summary>
    public async Task<Guid?> OwnerAsync(string? token, CancellationToken cancellationToken)
    {
        if (!Tokens.LooksValid(token))
        {
            return null;
        }

        var hash = Tokens.Hash(token!);
        return await db.CalendarFeeds
            .Where(feed => feed.TokenHash == hash && db.Users.Any(user => user.Id == feed.UserId && user.ErasedAt == null))
            .Select(feed => (Guid?)feed.UserId).SingleOrDefaultAsync(cancellationToken);
    }

    public Task<int> RevokeAsync(Guid userId, CancellationToken cancellationToken) =>
        db.CalendarFeeds.Where(feed => feed.UserId == userId).ExecuteDeleteAsync(cancellationToken);

    /// <summary>Stops every subscription at once (incident response, AC-10).</summary>
    public Task<int> RevokeEveryoneAsync(CancellationToken cancellationToken) =>
        db.CalendarFeeds.ExecuteDeleteAsync(cancellationToken);
}

/// <summary>The subscription as part of the account: exported, revoked with it, never merged.</summary>
internal sealed class CalendarFeedRecords(CalendarFeeds feeds) : IAccountDataSource
{
    public string Section => "calendarFeed";

    public IReadOnlyCollection<Type> Covers { get; } = [typeof(CalendarFeed)];

    public async Task<object?> ExportAsync(Guid userId, CancellationToken cancellationToken) =>
        await feeds.CreatedAtAsync(userId, cancellationToken) is { } createdAt ? new { CreatedAt = createdAt } : null;

    public Task<IReadOnlyList<ErasurePreviewItem>> PreviewErasureAsync(Guid userId, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<ErasurePreviewItem>>([]);

    public Task EraseAsync(Erasure erasure, CancellationToken cancellationToken) => feeds.RevokeAsync(erasure.UserId, cancellationToken);

    /// <summary>The guest's link is dropped: the member may have a link of their own.</summary>
    public Task MergeAsync(Guid guestId, Guid memberId, CancellationToken cancellationToken) => feeds.RevokeAsync(guestId, cancellationToken);

    public Task<int> EraseStaleAsync(StaleCutoffs cutoffs, CancellationToken cancellationToken) => Task.FromResult(0);
}
