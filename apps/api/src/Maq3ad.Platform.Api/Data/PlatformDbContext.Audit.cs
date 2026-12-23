using Maq3ad.Platform.Api.Audit;
using Maq3ad.Platform.Api.Auth;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Data;

public sealed partial class PlatformDbContext
{
    public DbSet<AuditEntry> AuditEntries => Set<AuditEntry>();

    partial void ConfigureAudit(ModelBuilder builder) => builder.Entity<AuditEntry>(entry =>
    {
        entry.Property(row => row.ActorRole).HasMaxLength(16);
        entry.Property(row => row.Action).HasMaxLength(64);
        entry.Property(row => row.SubjectKind).HasMaxLength(32);
        entry.Property(row => row.SubjectId).HasMaxLength(64);
        entry.Property(row => row.SubjectCode).HasMaxLength(16);
        entry.Property(row => row.Summary).HasMaxLength(300);
        entry.HasIndex(row => row.At);
        entry.HasIndex(row => new { row.ActorId, row.At });
        entry.HasIndex(row => new { row.SubjectKind, row.SubjectId });
        entry.HasOne<AppUser>().WithMany().HasForeignKey(row => row.ActorId).OnDelete(DeleteBehavior.Restrict);
    });
}
