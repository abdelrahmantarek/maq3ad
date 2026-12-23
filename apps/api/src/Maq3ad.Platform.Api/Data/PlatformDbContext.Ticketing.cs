using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Matches;
using Maq3ad.Platform.Api.Ticketing;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Data;

public sealed partial class PlatformDbContext
{
    public DbSet<SeatClaim> SeatClaims => Set<SeatClaim>();

    public DbSet<SeatRevision> SeatRevisions => Set<SeatRevision>();

    public DbSet<SeatHold> SeatHolds => Set<SeatHold>();

    public DbSet<TicketOrder> TicketOrders => Set<TicketOrder>();

    public DbSet<Ticket> Tickets => Set<Ticket>();

    partial void ConfigureTicketing(ModelBuilder builder)
    {
        builder.Entity<SeatClaim>(claim =>
        {
            claim.ToTable(table => table.HasCheckConstraint(
                "CK_SeatClaims_TemporaryHasOwner", """ "ExpiresAt" IS NULL OR "UserId" IS NOT NULL """));
            claim.HasKey(row => new { row.MatchId, row.Seat });
            claim.HasOne<Match>().WithMany().HasForeignKey(row => row.MatchId).OnDelete(DeleteBehavior.Restrict);
            claim.HasOne<TicketOrder>().WithMany().HasForeignKey(row => row.OrderId).OnDelete(DeleteBehavior.Restrict);

            // Most rows of a busy match are sold seats nobody asks about again; the partial indexes
            // stay small and serve "my seats", "seats of this order" and "what has run out".
            claim.HasIndex(row => new { row.MatchId, row.UserId }).HasFilter(""" "UserId" IS NOT NULL """);
            claim.HasIndex(row => row.OrderId).HasFilter(""" "OrderId" IS NOT NULL """);
            claim.HasIndex(row => row.ExpiresAt).HasFilter(""" "ExpiresAt" IS NOT NULL """);
            claim.HasIndex(row => row.ClaimedAt).HasMethod("brin");
        });

        builder.Entity<SeatRevision>(revision =>
        {
            revision.HasKey(row => row.MatchId);
            revision.HasOne<Match>().WithOne().HasForeignKey<SeatRevision>(row => row.MatchId).OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<SeatHold>(hold =>
        {
            hold.HasKey(row => new { row.MatchId, row.UserId });
            hold.HasOne<Match>().WithMany().HasForeignKey(row => row.MatchId).OnDelete(DeleteBehavior.Restrict);
            hold.HasOne<AppUser>().WithMany().HasForeignKey(row => row.UserId).OnDelete(DeleteBehavior.Cascade);
            hold.HasIndex(row => row.ExpiresAt);
        });

        builder.Entity<TicketOrder>(order =>
        {
            order.Property(row => row.Id).ValueGeneratedNever();
            order.Property(row => row.Code).HasMaxLength(ReferenceCodes.Length);
            order.HasIndex(row => row.Code).IsUnique();
            order.Property(row => row.Status).HasMaxLength(16);
            order.Property(row => row.ContactName).HasMaxLength(TicketOrder.ContactNameLength);
            order.Property(row => row.ContactPhone).HasMaxLength(Phones.MaxLength);
            order.Property(row => row.FeeRatePercent).HasPrecision(5, 2);
            order.Property(row => row.TermsVersion).HasMaxLength(32);
            order.Property(row => row.NoticeKind).HasMaxLength(ChangeNoticeKinds.MaxLength);
            order.Property(row => row.NoticeReason).HasMaxLength(TicketingRules.ReasonMaxLength);
            order.Ignore(row => row.Notice);
            order.HasIndex(row => new { row.UserId, row.CreatedAt });
            order.HasIndex(row => new { row.MatchId, row.Status });
            order.HasIndex(row => row.PaymentDueAt).HasFilter($""" "Status" = '{OrderStatuses.PendingPayment}' """);
            order.HasOne(row => row.Match).WithMany().HasForeignKey(row => row.MatchId).OnDelete(DeleteBehavior.Restrict);
            order.HasOne<AppUser>().WithMany().HasForeignKey(row => row.UserId).OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<OrderSeat>(seat =>
        {
            seat.ToTable("TicketOrderSeats");
            seat.HasKey(row => new { row.OrderId, row.Seat });
            seat.Property(row => row.Block).HasMaxLength(16);
            seat.HasOne<TicketOrder>().WithMany(order => order.Seats).HasForeignKey(row => row.OrderId);
        });

        builder.Entity<Ticket>(ticket =>
        {
            ticket.Property(row => row.Id).ValueGeneratedNever();
            ticket.Property(row => row.Code).HasMaxLength(ReferenceCodes.Length);
            ticket.HasIndex(row => row.Code).IsUnique();
            ticket.Property(row => row.Status).HasMaxLength(16);
            ticket.HasOne(row => row.Order).WithMany(order => order.Tickets).HasForeignKey(row => row.OrderId);

            // The claims decide who has a seat; this keeps the tickets honest as well.
            ticket.HasIndex(row => new { row.MatchId, row.Seat }).IsUnique()
                .HasFilter($""" "Status" <> '{TicketStatuses.Cancelled}' """);
        });

        builder.Entity<OrderEvent>(entry =>
        {
            entry.ToTable("TicketOrderEvents");
            entry.Property(row => row.From).HasMaxLength(16);
            entry.Property(row => row.To).HasMaxLength(16);
            entry.Property(row => row.Actor).HasMaxLength(16);
            entry.Property(row => row.Reason).HasMaxLength(TicketingRules.ReasonMaxLength);
            entry.HasOne<TicketOrder>().WithMany(order => order.History).HasForeignKey(row => row.OrderId);
        });
    }
}
