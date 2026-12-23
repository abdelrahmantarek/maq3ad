using Maq3ad.Platform.Api.Common;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Data;

public sealed partial class PlatformDbContext
{
    private readonly List<Action> afterCommit = [];

    public DbSet<ClaimedRequest> ClaimedRequests => Set<ClaimedRequest>();

    /// <summary>
    /// Runs the action once the outermost <see cref="Transactions.InTransactionAsync{T}"/> has committed, never when
    /// it is rolled back, and at once without a transaction. For quick work in memory that cannot fail.
    /// </summary>
    public void AfterCommit(Action action)
    {
        if (Database.CurrentTransaction is null)
        {
            action();
        }
        else
        {
            afterCommit.Add(action);
        }
    }

    internal void RunAfterCommit()
    {
        var actions = afterCommit.ToList();
        afterCommit.Clear();
        actions.ForEach(action => action());
    }

    internal void ForgetAfterCommit() => afterCommit.Clear();

    partial void ConfigureCommon(ModelBuilder builder)
    {
        builder.Entity<ClaimedRequest>(request =>
        {
            request.HasKey(row => new { row.ActorId, row.Scope, row.RequestId });
            request.Property(row => row.Scope).HasMaxLength(48);
            request.Property(row => row.RequestId).HasMaxLength(RequestIds.MaxLength);
            request.Property(row => row.Fingerprint).HasMaxLength(64);
            request.HasIndex(row => row.ClaimedAt);
        });
    }
}

/// <summary>One accepted <c>requestId</c>. Holds ids and a hash only, nothing about a person.</summary>
public sealed class ClaimedRequest
{
    public required Guid ActorId { get; init; }

    public required string Scope { get; init; }

    public required string RequestId { get; init; }

    public required string Fingerprint { get; init; }

    public required Guid SubjectId { get; init; }

    public required DateTimeOffset ClaimedAt { get; init; }
}
