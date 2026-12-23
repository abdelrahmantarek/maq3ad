using Maq3ad.Platform.Api.Auth;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Data;

/// <summary>
/// The platform's database. Each domain adds its tables in its own partial file
/// (<c>PlatformDbContext.&lt;Domain&gt;.cs</c>) by implementing its <c>Configure&lt;Domain&gt;</c>.
/// </summary>
public sealed partial class PlatformDbContext(DbContextOptions<PlatformDbContext> options)
    : IdentityUserContext<AppUser, Guid>(options)
{
    public const string Schema = "platform";

    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        BumpVersions();
        return base.SaveChanges(acceptAllChangesOnSuccess);
    }

    public override Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
    {
        BumpVersions();
        return base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
    }

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);
        builder.HasDefaultSchema(Schema);
        builder.HasPostgresExtension("btree_gist");

        ConfigureAuth(builder);
        ConfigurePayments(builder);
        ConfigureSchedule(builder);
        ConfigureAudit(builder);
        ConfigureMatches(builder);
        ConfigureTicketing(builder);
        ConfigurePitches(builder);
        ConfigurePanel(builder);
        ConfigureCommon(builder);

        foreach (var entity in builder.Model.GetEntityTypes().Where(type => typeof(IVersioned).IsAssignableFrom(type.ClrType)))
        {
            builder.Entity(entity.ClrType).Property(nameof(IVersioned.Version)).IsConcurrencyToken();
        }
    }

    partial void ConfigureAuth(ModelBuilder builder);

    partial void ConfigurePayments(ModelBuilder builder);

    partial void ConfigureSchedule(ModelBuilder builder);

    partial void ConfigureAudit(ModelBuilder builder);

    partial void ConfigureMatches(ModelBuilder builder);

    partial void ConfigureTicketing(ModelBuilder builder);

    partial void ConfigurePitches(ModelBuilder builder);

    partial void ConfigurePanel(ModelBuilder builder);

    partial void ConfigureCommon(ModelBuilder builder);

    private void BumpVersions()
    {
        foreach (var entry in ChangeTracker.Entries<IVersioned>().Where(entry => entry.State == EntityState.Modified))
        {
            entry.Property(row => row.Version).CurrentValue = entry.Property(row => row.Version).OriginalValue + 1;
        }
    }
}

/// <summary>
/// A row whose updates are checked against the version they were based on. The number grows by one
/// with every tracked save; a bulk <c>ExecuteUpdate</c> has to set it itself.
/// </summary>
public interface IVersioned
{
    int Version { get; set; }
}
