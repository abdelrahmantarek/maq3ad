using Maq3ad.Platform.Api.Audit;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Matches;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Ticketing;

/// <summary>Tickets at the stadium gate.</summary>
public sealed class GateService(
    PlatformDbContext db, OrderLifecycle lifecycle, TicketTokens tokens, IAuditLog audit,
    IOptions<TicketingOptions> options, TimeProvider time)
{
    private const int CodeMaxLength = 200;

    /// <summary>
    /// Admits the ticket, once: the order is locked while it is decided, so of two scans at the same
    /// moment one is admitted, and a ticket cannot be used and refunded at the same time.
    /// </summary>
    public async Task<Result<CheckInOutcome>> CheckInAsync(CheckInRequest request, CancellationToken cancellationToken)
    {
        if (new InputChecks().Text(request.Code, "code", CodeMaxLength).Failed(out var invalid))
        {
            return invalid;
        }

        if (await FindAsync(request.Code!.Trim(), cancellationToken) is not { } scanned)
        {
            return new CheckInOutcome(CheckInResults.Invalid, null, null);
        }

        return await db.InTransactionAsync<CheckInOutcome>(async token =>
        {
            var order = (await lifecycle.LockAsync(scanned.OrderId, token))!;
            var ticket = order.Tickets.Single(row => row.Id == scanned.Id);
            var now = time.Now();
            var result = TicketingRules.CheckIn(
                ticket.Status,
                request.MatchId is null || request.MatchId == ticket.MatchId,
                TicketingRules.GatesOpenAt(order.Match.KickoffAt, options.Value.GatesOpenHoursBefore),
                MatchesRules.EndsAt(order.Match.KickoffAt),
                now);
            if (result == CheckInResults.Admitted)
            {
                ticket.Status = TicketStatuses.Used;
                ticket.UsedAt = now;
                if (order.Notice is { NeedsAnswer: true } notice)
                {
                    // Whoever walks in has accepted the new date.
                    order.Notice = notice with { NeedsAnswer = false };
                }

                await db.SaveChangesAsync(token);
                await audit.RecordAsync("ticket.checkIn", "ticket", ticket.Id, ticket.Code, cancellationToken: token);
            }

            return new CheckInOutcome(result, await DescribeAsync(order, ticket, token), ticket.UsedAt);
        }, cancellationToken);
    }

    /// <summary>
    /// How many are inside, of how many who can be. Somebody who went in stays counted after the
    /// order was cancelled: the ticket is void then, and the person still in the stadium.
    /// </summary>
    public async Task<Result<CheckInStats>> StatsAsync(Guid? matchId, CancellationToken cancellationToken)
    {
        if (matchId is null)
        {
            return InputChecks.Fail("matchId", FieldErrors.Required);
        }

        if (!await db.Matches.AnyAsync(match => match.Id == matchId, cancellationToken))
        {
            return CommonErrors.NotFound;
        }

        var counts = await db.Tickets
            .Where(ticket => ticket.MatchId == matchId && (ticket.UsedAt != null || ticket.Status != TicketStatuses.Cancelled))
            .GroupBy(ticket => ticket.UsedAt != null)
            .Select(group => new { Admitted = group.Key, Count = group.Count() })
            .ToDictionaryAsync(group => group.Admitted, group => group.Count, cancellationToken);
        return new CheckInStats(counts.GetValueOrDefault(true), counts.Values.Sum());
    }

    private async Task<Scanned?> FindAsync(string code, CancellationToken cancellationToken)
    {
        IQueryable<Ticket> tickets = db.Tickets;
        if (TicketTokens.LooksLikeToken(code))
        {
            if (!tokens.TryRead(code, out var ticketId))
            {
                return null;
            }

            tickets = tickets.Where(ticket => ticket.Id == ticketId);
        }
        else if (ReferenceCodes.Normalize(code, ReferenceCodes.Ticket) is { } reference)
        {
            tickets = tickets.Where(ticket => ticket.Code == reference);
        }
        else
        {
            return null;
        }

        return await tickets.Select(ticket => new Scanned(ticket.Id, ticket.OrderId)).SingleOrDefaultAsync(cancellationToken);
    }

    private async Task<GateTicket> DescribeAsync(TicketOrder order, Ticket ticket, CancellationToken cancellationToken)
    {
        var seat = order.Seats.Single(row => row.Seat == ticket.Seat);
        var match = await db.Matches.AsNoTracking()
            .Include(row => row.HomeTeam)
            .Include(row => row.AwayTeam)
            .Include(row => row.Layout).ThenInclude(layout => layout.Categories)
            .SingleAsync(row => row.Id == ticket.MatchId, cancellationToken);
        var category = match.Layout.Categories.Single(row => row.CategoryId == seat.CategoryId);
        return new GateTicket(ticket.Code, seat.Block, seat.Row, seat.Number, category.Name, match.Title, match.KickoffAt);
    }

    private sealed record Scanned(Guid Id, Guid OrderId);
}
