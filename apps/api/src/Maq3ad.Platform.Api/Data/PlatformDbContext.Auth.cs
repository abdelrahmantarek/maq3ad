using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Data;

public sealed partial class PlatformDbContext
{
    public DbSet<UserSession> UserSessions => Set<UserSession>();

    public DbSet<ConsentRecord> ConsentRecords => Set<ConsentRecord>();

    public DbSet<AccountToken> AccountTokens => Set<AccountToken>();

    public DbSet<DataRequest> DataRequests => Set<DataRequest>();

    partial void ConfigureAuth(ModelBuilder builder)
    {
        builder.Entity<AppUser>(user =>
        {
            user.ToTable("Users");
            user.Property(row => row.Kind).HasMaxLength(16);
            user.Property(row => row.StaffRole).HasMaxLength(16);
            user.Property(row => row.Name).HasMaxLength(AppUser.NameLength);
            user.Property(row => row.Locale).HasMaxLength(2);
            user.Property(row => row.PhoneNumber).HasMaxLength(Phones.MaxLength);
            user.Property(row => row.PasswordHash).HasMaxLength(256);
            user.Property(row => row.SecurityStamp).HasMaxLength(64);
            user.Property(row => row.ConcurrencyStamp).HasMaxLength(64);
            // One address is one account, for customers and staff alike.
            user.HasIndex(row => row.NormalizedEmail).HasDatabaseName("IX_Users_NormalizedEmail").IsUnique();
            user.HasIndex(row => new { row.Kind, row.CreatedAt });
            user.HasIndex(row => row.MergedIntoId);
            user.HasOne<AppUser>().WithMany().HasForeignKey(row => row.MergedIntoId).OnDelete(DeleteBehavior.Restrict);
        });
        // Identity brings tables for claims, external logins and its own tokens; nothing here uses them.
        builder.Ignore<IdentityUserClaim<Guid>>();
        builder.Ignore<IdentityUserLogin<Guid>>();
        builder.Ignore<IdentityUserToken<Guid>>();

        builder.Entity<UserSession>(session =>
        {
            session.Property(row => row.TokenHash).HasMaxLength(32);
            session.Property(row => row.Realm).HasMaxLength(16);
            session.Property(row => row.SecurityStamp).HasMaxLength(64);
            session.HasIndex(row => row.TokenHash).IsUnique();
            session.HasIndex(row => row.UserId);
            session.HasIndex(row => row.ExpiresAt);
            session.HasOne<AppUser>().WithMany().HasForeignKey(row => row.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<ConsentRecord>(consent =>
        {
            consent.Property(row => row.Kind).HasMaxLength(24);
            consent.Property(row => row.TextVersion).HasMaxLength(32);
            consent.Property(row => row.Language).HasMaxLength(2);
            consent.Property(row => row.Source).HasMaxLength(24);
            consent.HasIndex(row => new { row.UserId, row.At });
            consent.HasOne<AppUser>().WithMany().HasForeignKey(row => row.UserId).OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<AccountToken>(token =>
        {
            token.Property(row => row.Purpose).HasMaxLength(24);
            token.Property(row => row.TokenHash).HasMaxLength(32);
            token.HasIndex(row => row.TokenHash).IsUnique();
            token.HasIndex(row => new { row.UserId, row.Purpose });
            token.HasOne<AppUser>().WithMany().HasForeignKey(row => row.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<DataRequest>(request =>
        {
            request.Property(row => row.Kind).HasMaxLength(16);
            request.Property(row => row.Channel).HasMaxLength(16);
            request.Property(row => row.Outcome).HasMaxLength(24);
            request.HasIndex(row => row.At);
        });
    }
}
