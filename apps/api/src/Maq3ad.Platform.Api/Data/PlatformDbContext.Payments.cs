using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Payments;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Data;

public sealed partial class PlatformDbContext
{
    public DbSet<Payment> Payments => Set<Payment>();

    partial void ConfigurePayments(ModelBuilder builder) => builder.Entity<Payment>(payment =>
    {
        payment.Property(row => row.Provider).HasMaxLength(16);
        payment.Property(row => row.SubjectKind).HasMaxLength(16);
        payment.Property(row => row.Status).HasMaxLength(16);
        payment.Property(row => row.Currency).HasMaxLength(3);
        payment.HasIndex(row => new { row.SubjectKind, row.SubjectId });
        payment.HasIndex(row => row.CustomerId);
        // One order or booking is never paid twice.
        payment.HasIndex(row => new { row.SubjectKind, row.SubjectId })
            .HasDatabaseName("UX_Payments_OneLivePerSubject")
            .IsUnique()
            .HasFilter("\"Status\" IN ('pending', 'succeeded')");
        payment.HasOne<AppUser>().WithMany().HasForeignKey(row => row.CustomerId).OnDelete(DeleteBehavior.Restrict);
        payment.ToTable(table => table.HasCheckConstraint("CK_Payments_Amount", "\"AmountMinor\" >= 0"));
    });
}
