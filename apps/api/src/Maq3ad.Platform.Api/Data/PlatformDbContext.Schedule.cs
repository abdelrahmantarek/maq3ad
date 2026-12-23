using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Schedule;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Data;

public sealed partial class PlatformDbContext
{
    public DbSet<CalendarFeed> CalendarFeeds => Set<CalendarFeed>();

    partial void ConfigureSchedule(ModelBuilder builder) => builder.Entity<CalendarFeed>(feed =>
    {
        feed.HasKey(row => row.UserId);
        feed.Property(row => row.TokenHash).HasMaxLength(32);
        feed.HasIndex(row => row.TokenHash).IsUnique();
        feed.HasOne<AppUser>().WithOne().HasForeignKey<CalendarFeed>(row => row.UserId).OnDelete(DeleteBehavior.Cascade);
    });
}
