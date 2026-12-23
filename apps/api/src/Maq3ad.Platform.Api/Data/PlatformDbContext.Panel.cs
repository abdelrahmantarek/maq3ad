using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Panel;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Data;

public sealed partial class PlatformDbContext
{
    public DbSet<StaffTwoFactor> StaffTwoFactors => Set<StaffTwoFactor>();

    public DbSet<StaffRecoveryCode> StaffRecoveryCodes => Set<StaffRecoveryCode>();

    public DbSet<StaffTemporaryPassword> StaffTemporaryPasswords => Set<StaffTemporaryPassword>();

    public DbSet<MaintenanceRun> MaintenanceRuns => Set<MaintenanceRun>();

    partial void ConfigurePanel(ModelBuilder builder)
    {
        builder.Entity<StaffTwoFactor>(factor =>
        {
            factor.HasKey(row => row.UserId);
            factor.Property(row => row.UserId).ValueGeneratedNever();
            factor.Property(row => row.SealedSecret).HasMaxLength(StaffTwoFactor.SealedSecretMaxLength);
            factor.HasOne<AppUser>().WithOne().HasForeignKey<StaffTwoFactor>(row => row.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<StaffRecoveryCode>(code =>
        {
            code.Property(row => row.Salt).HasMaxLength(RecoveryCodes.SaltBytes);
            code.Property(row => row.Hash).HasMaxLength(RecoveryCodes.HashBytes);
            code.HasIndex(row => row.UserId);
            code.HasOne<AppUser>().WithMany().HasForeignKey(row => row.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<StaffTemporaryPassword>(password =>
        {
            password.HasKey(row => row.UserId);
            password.Property(row => row.UserId).ValueGeneratedNever();
            password.HasOne<AppUser>().WithOne().HasForeignKey<StaffTemporaryPassword>(row => row.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<MaintenanceRun>(run =>
        {
            run.Property(row => row.Kind).HasMaxLength(MaintenanceRun.KindMaxLength);
            run.HasIndex(row => row.RanAt);
            run.HasIndex(row => new { row.Kind, row.Slot }).HasDatabaseName("UX_MaintenanceRuns_Slot").IsUnique()
                .HasFilter("\"Slot\" IS NOT NULL");
        });
    }
}
