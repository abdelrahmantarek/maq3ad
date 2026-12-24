using System.Text.Json;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Pitches;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Maq3ad.Platform.Api.Data;

public sealed partial class PlatformDbContext
{
    public DbSet<Area> Areas => Set<Area>();

    public DbSet<Facility> Facilities => Set<Facility>();

    public DbSet<Pitch> Pitches => Set<Pitch>();

    public DbSet<PitchBooking> PitchBookings => Set<PitchBooking>();

    public DbSet<PitchBookingLine> PitchBookingLines => Set<PitchBookingLine>();

    public DbSet<PitchBookingHistory> PitchBookingHistory => Set<PitchBookingHistory>();

    public DbSet<PitchBlock> PitchBlocks => Set<PitchBlock>();

    public DbSet<PitchOccupancy> PitchOccupancies => Set<PitchOccupancy>();

    partial void ConfigurePitches(ModelBuilder builder)
    {
        builder.Entity<Area>(area =>
        {
            area.Property(row => row.Slug).HasMaxLength(64);
            area.HasLocalized(row => row.Name, 80);
            area.HasLocalized(row => row.City, 80);
            area.HasIndex(row => row.Slug).IsUnique();
        });

        builder.Entity<Facility>(facility =>
        {
            facility.Property(row => row.Slug).HasMaxLength(64);
            facility.HasLocalized(row => row.Name, 120);
            facility.HasLocalized(row => row.Address, 200);
            facility.Property(row => row.TimeZone).HasMaxLength(64);
            facility.PrimitiveCollection(row => row.Amenities).ElementType().HasMaxLength(16);
            facility.HasIndex(row => row.Slug).IsUnique();
            facility.HasOne(row => row.Area).WithMany().HasForeignKey(row => row.AreaId).OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<Pitch>(pitch =>
        {
            pitch.Property(row => row.Slug).HasMaxLength(64);
            pitch.HasLocalized(row => row.Name, 120);
            pitch.HasLocalized(row => row.Description, 600);
            pitch.Property(row => row.Sport).HasMaxLength(16);
            pitch.Property(row => row.Surface).HasMaxLength(16);
            StoreAsJson(pitch.Property(row => row.OpeningHours));
            StoreAsJson(pitch.Property(row => row.PeakRules));
            pitch.HasIndex(row => row.Slug).IsUnique();
            pitch.HasOne(row => row.Facility).WithMany().HasForeignKey(row => row.FacilityId).OnDelete(DeleteBehavior.Restrict);
            pitch.ToTable(table =>
            {
                table.HasCheckConstraint("CK_Pitches_Prices", "\"PriceMinor\" > 0 AND \"PeakPriceMinor\" > 0");
                table.HasCheckConstraint("CK_Pitches_Slots", "\"SlotMinutes\" > 0 AND \"MaxSlots\" > 0");
            });
        });

        builder.Entity<PitchBooking>(booking =>
        {
            booking.Property(row => row.Code).HasMaxLength(ReferenceCodes.Length);
            booking.Property(row => row.Source).HasMaxLength(8);
            booking.Property(row => row.Status).HasMaxLength(16);
            booking.Property(row => row.ContactName).HasMaxLength(AppUser.NameLength);
            booking.Property(row => row.ContactPhone).HasMaxLength(Phones.MaxLength);
            booking.Property(row => row.Note).HasMaxLength(PitchLimits.NoteLength);
            booking.Property(row => row.NoticeKind).HasMaxLength(ChangeNoticeKinds.MaxLength);
            booking.Property(row => row.NoticeReason).HasMaxLength(PitchLimits.ReasonLength);
            booking.Property(row => row.TermsVersion).HasMaxLength(32);
            booking.Ignore(row => row.CancelDeadlineAt);
            booking.Ignore(row => row.DeadlineAt);
            booking.HasIndex(row => row.Code).IsUnique();
            booking.HasIndex(row => new { row.CustomerId, row.StartsAt });
            booking.HasIndex(row => new { row.PitchId, row.StartsAt });
            booking.HasIndex(row => row.StartsAt);
            booking.HasIndex(row => row.PaymentId);
            // The expiry worker only ever looks at live rows.
            booking.HasIndex(row => new { row.Status, row.EndsAt })
                .HasFilter("\"Status\" IN ('held', 'pendingPayment', 'confirmed')");
            booking.HasOne(row => row.Pitch).WithMany().HasForeignKey(row => row.PitchId).OnDelete(DeleteBehavior.Restrict);
            booking.HasOne<AppUser>().WithMany().HasForeignKey(row => row.CustomerId).OnDelete(DeleteBehavior.Restrict);
            booking.HasMany(row => row.Lines).WithOne().HasForeignKey(line => line.BookingId).OnDelete(DeleteBehavior.Cascade);
            booking.ToTable(table =>
            {
                table.HasCheckConstraint("CK_PitchBookings_Time", "\"EndsAt\" > \"StartsAt\"");
                table.HasCheckConstraint("CK_PitchBookings_Total", "\"TotalMinor\" = \"SubtotalMinor\" + \"FeesMinor\"");
                table.HasCheckConstraint("CK_PitchBookings_Status",
                    $"\"Status\" IN ({string.Join(", ", PitchBookingStatus.All.Select(status => $"'{status}'"))})");
            });
        });

        builder.Entity<PitchBookingLine>(line =>
        {
            line.HasKey(row => new { row.BookingId, row.Position });
            line.Property(row => row.LocalStart).HasMaxLength(5);
        });

        builder.Entity<PitchBookingHistory>(history =>
        {
            history.Property(row => row.From).HasMaxLength(16);
            history.Property(row => row.To).HasMaxLength(16);
            history.Property(row => row.Actor).HasMaxLength(16);
            history.Property(row => row.ActorName).HasMaxLength(AppUser.NameLength);
            history.Property(row => row.Reason).HasMaxLength(PitchLimits.ReasonLength);
            history.HasIndex(row => row.BookingId);
            history.HasOne<PitchBooking>().WithMany().HasForeignKey(row => row.BookingId).OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<PitchBlock>(block =>
        {
            block.Property(row => row.Reason).HasMaxLength(PitchLimits.ReasonLength);
            block.Property(row => row.CreatedByName).HasMaxLength(AppUser.NameLength);
            block.HasIndex(row => new { row.PitchId, row.StartsAt });
            block.HasOne<Pitch>().WithMany().HasForeignKey(row => row.PitchId).OnDelete(DeleteBehavior.Restrict);
            block.ToTable(table => table.HasCheckConstraint("CK_PitchBlocks_Time", "\"EndsAt\" > \"StartsAt\""));
        });

        builder.Entity<PitchOccupancy>(occupancy =>
        {
            occupancy.HasIndex(row => row.BookingId).IsUnique();
            occupancy.HasIndex(row => row.BlockId).IsUnique();
            occupancy.HasOne<Pitch>().WithMany().HasForeignKey(row => row.PitchId).OnDelete(DeleteBehavior.Restrict);
            occupancy.HasOne<PitchBooking>().WithMany().HasForeignKey(row => row.BookingId).OnDelete(DeleteBehavior.Cascade);
            occupancy.HasOne<PitchBlock>().WithMany().HasForeignKey(row => row.BlockId).OnDelete(DeleteBehavior.Cascade);
            occupancy.ToTable(table =>
            {
                table.HasCheckConstraint("CK_PitchOccupancies_Time", "\"EndsAt\" > \"StartsAt\"");
                table.HasCheckConstraint("CK_PitchOccupancies_Owner", "num_nonnulls(\"BookingId\", \"BlockId\") = 1");
            });
        });
    }

    /// <summary>Small immutable lists that are always read and written whole.</summary>
    private static void StoreAsJson<T>(PropertyBuilder<IReadOnlyList<T>> property) => property
        .HasColumnType("jsonb")
        .HasConversion(
            list => JsonSerializer.Serialize(list, Json.Options),
            text => JsonSerializer.Deserialize<List<T>>(text, Json.Options)!,
            new ValueComparer<IReadOnlyList<T>>(
                (left, right) => JsonSerializer.Serialize(left, Json.Options) == JsonSerializer.Serialize(right, Json.Options),
                list => JsonSerializer.Serialize(list, Json.Options).GetHashCode(),
                list => list));
}
