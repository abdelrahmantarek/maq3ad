using Maq3ad.Platform.Api.Common;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Data;

public sealed partial class PlatformDbContext
{
    public DbSet<ClaimedRequest> ClaimedRequests => Set<ClaimedRequest>();

    public DbSet<SchemaState> SchemaStates => Set<SchemaState>();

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

        builder.Entity<SchemaState>(state =>
        {
            state.HasKey(row => row.Id);
            state.Property(row => row.Id).ValueGeneratedNever();
            state.Property(row => row.ModelHash).HasMaxLength(64);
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

/// <summary>Remembers which model the tables were created from, to tell when they are out of date.</summary>
public sealed class SchemaState
{
    public int Id { get; init; } = 1;

    public required string ModelHash { get; set; }
}
