using Maq3ad.Platform.Api.Matches;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Data;

public sealed partial class PlatformDbContext
{
    public DbSet<Team> Teams => Set<Team>();

    public DbSet<Competition> Competitions => Set<Competition>();

    public DbSet<Stadium> Stadiums => Set<Stadium>();

    public DbSet<Match> Matches => Set<Match>();

    partial void ConfigureMatches(ModelBuilder builder)
    {
        builder.Entity<Team>(team =>
        {
            team.Property(row => row.Id).ValueGeneratedNever();
            team.Property(row => row.Slug).HasMaxLength(64);
            team.HasIndex(row => row.Slug).IsUnique();
            team.HasLocalized(row => row.Name, 80);
            team.Property(row => row.Short).HasMaxLength(4);
            team.Property(row => row.PrimaryColor).HasMaxLength(7);
            team.Property(row => row.SecondaryColor).HasMaxLength(7);
        });

        builder.Entity<Competition>(competition =>
        {
            competition.Property(row => row.Id).ValueGeneratedNever();
            competition.Property(row => row.Slug).HasMaxLength(64);
            competition.HasIndex(row => row.Slug).IsUnique();
            competition.HasLocalized(row => row.Name, 80);
        });

        builder.Entity<Stadium>(stadium =>
        {
            stadium.Property(row => row.Id).ValueGeneratedNever();
            stadium.Property(row => row.Slug).HasMaxLength(64);
            stadium.HasIndex(row => row.Slug).IsUnique();
            stadium.HasLocalized(row => row.Name, 80);
            stadium.HasLocalized(row => row.City, 80);
            stadium.Property(row => row.TimeZone).HasMaxLength(64);
            stadium.Property(row => row.LayoutKey).HasMaxLength(64);
            stadium.Property(row => row.LayoutVersion).HasMaxLength(32);
            stadium.HasMany(row => row.Categories).WithOne().HasForeignKey(row => row.StadiumId);
        });

        builder.Entity<SeatCategory>(category =>
        {
            category.ToTable("SeatCategories");
            category.HasKey(row => new { row.StadiumId, row.CategoryId });
            category.Property(row => row.CategoryId).ValueGeneratedNever();
            category.HasLocalized(row => row.Name, 80);
            category.Property(row => row.Color).HasMaxLength(7);
        });

        builder.Entity<Match>(match =>
        {
            match.ToTable(table =>
            {
                table.HasCheckConstraint("CK_Matches_Teams", """ "HomeTeamId" <> "AwayTeamId" """);
                table.HasCheckConstraint("CK_Matches_SalesWindow", """ "SalesOpenAt" < "SalesCloseAt" """);
            });
            match.Property(row => row.Id).ValueGeneratedNever();
            match.Property(row => row.Slug).HasMaxLength(160);
            match.HasIndex(row => row.Slug).IsUnique();
            match.HasLocalized(row => row.Round, 80, required: false);
            match.Property(row => row.LayoutKey).HasMaxLength(64);
            match.Property(row => row.LayoutVersion).HasMaxLength(32);
            match.Property(row => row.CancelReason).HasMaxLength(200);
            match.Ignore(row => row.Timeline);
            match.Ignore(row => row.Title);
            match.HasIndex(row => row.KickoffAt);
            match.HasOne(row => row.Competition).WithMany().HasForeignKey(row => row.CompetitionId).OnDelete(DeleteBehavior.Restrict);
            match.HasOne(row => row.HomeTeam).WithMany().HasForeignKey(row => row.HomeTeamId).OnDelete(DeleteBehavior.Restrict);
            match.HasOne(row => row.AwayTeam).WithMany().HasForeignKey(row => row.AwayTeamId).OnDelete(DeleteBehavior.Restrict);
            match.HasOne(row => row.Stadium).WithMany().HasForeignKey(row => row.StadiumId).OnDelete(DeleteBehavior.Restrict);
            match.HasMany(row => row.Prices).WithOne().HasForeignKey(row => row.MatchId);
        });

        builder.Entity<MatchPrice>(price =>
        {
            price.ToTable("MatchPrices", table => table.HasCheckConstraint("CK_MatchPrices_Positive", """ "PriceMinor" > 0 """));
            price.HasKey(row => new { row.MatchId, row.CategoryId });
            price.Property(row => row.CategoryId).ValueGeneratedNever();
        });
    }
}
