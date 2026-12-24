using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Matches;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Ticketing;

/// <summary>A customer's basket for one match: the seats held for them and its single deadline.</summary>
public sealed class HoldsService(
    PlatformDbContext db, SeatLedger ledger, StadiumLayouts layouts, IOptions<TicketingOptions> options, TimeProvider time)
{
    /// <summary>The live hold, or null when there is none (or it has run out).</summary>
    public async Task<Result<TicketHold?>> FindAsync(Guid matchId, Guid userId, CancellationToken cancellationToken)
    {
        var match = await db.Matches.AsNoTracking().SingleOrDefaultAsync(row => row.Id == matchId, cancellationToken);
        return match is null ? CommonErrors.NotFound : await DescribeAsync(match, userId, cancellationToken);
    }

    /// <summary>
    /// Makes the hold consist of exactly these seats, all of them or none: when one cannot be had,
    /// the hold stays as it was. An empty list releases the hold and answers null.
    /// </summary>
    public async Task<Result<TicketHold?>> SetAsync(
        Guid matchId, Guid userId, IReadOnlyList<int> seats, CancellationToken cancellationToken)
    {
        if (seats.Count == 0)
        {
            var released = await ReleaseAsync(matchId, userId, cancellationToken);
            return released.Failed ? released.Error : Result<TicketHold?>.Of(null);
        }

        var wanted = seats.Distinct().Order().ToArray();
        var match = await db.ChangeSeatsAsync<Match>(async token =>
        {
            await ledger.LockBasketAsync(matchId, userId, token);
            await ledger.LockMatchAsync(matchId, token);
            var match = await db.Matches.AsNoTracking().Include(row => row.Prices)
                .SingleOrDefaultAsync(row => row.Id == matchId, token);
            if (match is null)
            {
                return CommonErrors.NotFound;
            }

            var now = time.Now();
            switch (MatchesRules.Window(match.Timeline, now))
            {
                case SalesStatuses.OnSale:
                    break;
                case SalesStatuses.Scheduled:
                    return TicketingErrors.SalesNotOpen;
                default:
                    return TicketingErrors.SalesClosed;
            }

            return await ClaimAsync(match, userId, wanted, now, token) is { } error ? error : match;
        }, cancellationToken);
        return match.Failed ? match.Error : await DescribeAsync(match.Value, userId, cancellationToken);
    }

    /// <summary>Gives the seats back. Always possible, and fine to repeat.</summary>
    public async Task<Result> ReleaseAsync(Guid matchId, Guid userId, CancellationToken cancellationToken)
    {
        var done = await db.ChangeSeatsAsync<bool>(async token =>
        {
            if (!await db.Matches.AnyAsync(match => match.Id == matchId, token))
            {
                return CommonErrors.NotFound;
            }

            await ledger.LockBasketAsync(matchId, userId, token);
            await db.SeatHolds.Where(hold => hold.MatchId == matchId && hold.UserId == userId).ExecuteDeleteAsync(token);
            if (await ledger.ReleaseHeldAsync(matchId, userId, keep: [], token) > 0)
            {
                await ledger.TouchAsync(matchId, token);
            }

            return true;
        }, cancellationToken);
        return done.Failed ? done.Error : Result.Ok;
    }

    private async Task<Error?> ClaimAsync(
        Match match, Guid userId, int[] wanted, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var layout = await layouts.GetAsync(db, match.LayoutKey, match.LayoutVersion, cancellationToken);
        var prices = match.Prices.ToDictionary(price => price.CategoryId, price => price.PriceMinor);
        var invalid = wanted.Where(seat => !layout.Contains(seat) || !prices.ContainsKey(layout.CategoryOf(seat))).ToArray();
        if (invalid.Length > 0)
        {
            return TicketingErrors.InvalidSeat.With(("seats", invalid.Take(20).ToArray()));
        }

        var policy = options.Value;
        var owned = await ledger.CountOrderedAsync(match.Id, userId, now, cancellationToken);
        if (!TicketingRules.FitsLimit(wanted.Length, owned, policy.MaxSeatsPerCustomer))
        {
            return TicketingErrors.TooManySeats.With(("max", policy.MaxSeatsPerCustomer), ("owned", owned));
        }

        var held = await db.SeatClaims.AsNoTracking()
            .Where(claim => claim.MatchId == match.Id && claim.UserId == userId && claim.OrderId == null && claim.ExpiresAt > now)
            .ToDictionaryAsync(claim => claim.Seat, claim => claim.ExpiresAt, cancellationToken);
        var expiresAt = TicketingRules.HoldDeadline(held.Values.Max(), now, policy.HoldMinutes);

        // Seats already in the basket are left alone: they keep the price they were shown with.
        var missing = wanted.Except(held.Keys).ToArray();
        if (missing.Length > 0)
        {
            var claimed = await ledger.ClaimAsync(
                match.Id,
                userId,
                [.. missing.Select(seat => Wanted(seat, layout.CategoryOf(seat), prices[layout.CategoryOf(seat)]))],
                expiresAt,
                now,
                cancellationToken);
            if (claimed.Count < missing.Length)
            {
                return TicketingErrors.SeatsUnavailable.With(("seats", missing.Where(seat => !claimed.Contains(seat)).ToArray()));
            }
        }

        var dropped = await ledger.ReleaseHeldAsync(match.Id, userId, wanted, cancellationToken);
        if (held.Count == 0)
        {
            await db.SeatHolds.Where(row => row.MatchId == match.Id && row.UserId == userId).ExecuteDeleteAsync(cancellationToken);
            db.SeatHolds.Add(new SeatHold
            {
                MatchId = match.Id,
                UserId = userId,
                Id = Guid.CreateVersion7(now),
                CreatedAt = now,
                ExpiresAt = expiresAt,
            });
            await db.SaveChangesAsync(cancellationToken);
        }

        if (missing.Length > 0 || dropped > 0)
        {
            await ledger.TouchAsync(match.Id, cancellationToken);
        }

        return null;
    }

    private async Task<Result<TicketHold?>> DescribeAsync(Match match, Guid userId, CancellationToken cancellationToken)
    {
        var now = time.Now();
        var claims = await db.SeatClaims.AsNoTracking()
            .Where(claim => claim.MatchId == match.Id && claim.UserId == userId && claim.OrderId == null && claim.ExpiresAt > now)
            .OrderBy(claim => claim.Seat)
            .ToListAsync(cancellationToken);
        if (claims.Count == 0)
        {
            return Result<TicketHold?>.Of(null);
        }

        var layout = await layouts.GetAsync(db, match.LayoutKey, match.LayoutVersion, cancellationToken);
        var deadline = TicketingRules.CancelDeadline(match.KickoffAt, options.Value.CancelUntilHoursBefore);
        return new TicketHold(
            match.Id,
            [.. claims.Select(claim => SeatLine.From(layout.Locate(claim.Seat), claim.PriceMinor, claim.FeeMinor))],
            claims[0].ExpiresAt!.Value,
            Pricing.Of(claims.Sum(claim => claim.PriceMinor), claims.Sum(claim => claim.FeeMinor)),
            deadline,
            TicketingRules.IsBeforeDeadline(deadline, now),
            now);
    }

    private WantedSeat Wanted(int seat, int categoryId, long priceMinor) =>
        new(seat, categoryId, priceMinor, Money.Fee(priceMinor, options.Value.FeeRatePercent));
}
