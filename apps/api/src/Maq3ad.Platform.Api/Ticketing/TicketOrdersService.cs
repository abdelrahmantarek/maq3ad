using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Demo;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Matches;
using Maq3ad.Platform.Api.Payments;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Ticketing;

/// <summary>A customer's own orders: from the hold to the payment, and cancelling.</summary>
public sealed class TicketOrdersService(
    PlatformDbContext db,
    SeatLedger ledger,
    OrderLifecycle lifecycle,
    OrderDescriptions descriptions,
    PaymentsService payments,
    IRequestLedger requests,
    IConsentLog consents,
    IDemoMode demo,
    TicketTokens tokens,
    StadiumLayouts layouts,
    IOptions<TicketingOptions> options,
    TimeProvider time)
{
    /// <summary>
    /// Turns the customer's whole hold into an order that waits for its payment, if it is still the
    /// one they saw: another tab may have changed it, and nobody pays for something unseen.
    /// </summary>
    public async Task<Result<TicketOrderInfo>> CreateAsync(
        Guid userId, string language, CreateOrderRequest request, CancellationToken cancellationToken)
    {
        var checks = new InputChecks()
            .RequestId(request.RequestId)
            .That(request.MatchId is not null, "matchId", FieldErrors.Required)
            .That(request.Seats is not null, "seats", FieldErrors.Required)
            .That(IsSeatSet(request.Seats), "seats", FieldErrors.Invalid)
            .That(request.TotalMinor is not null, "totalMinor", FieldErrors.Required)
            .That(request.TotalMinor > 0, "totalMinor", FieldErrors.Invalid);
        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        var typed = Contact.Clean(request.Contact);
        if (typed.Failed)
        {
            return typed.Error;
        }

        var accepted = consents.Check(request.Acceptance);
        if (accepted.Failed)
        {
            return accepted.Error;
        }

        var matchId = request.MatchId!.Value;
        var seen = new SeenSummary([.. request.Seats!.Order()], request.TotalMinor!.Value);
        var fingerprint = RequestIds.Fingerprint(
            matchId, seen.Seats, seen.TotalMinor, tokens.Blind(typed.Value.Name, typed.Value.Phone));
        var orderId = Guid.CreateVersion7(time.Now());
        var created = await db.ChangeSeatsAsync<Guid>(async token =>
        {
            var claim = await requests.ClaimAsync(userId, "ticketOrder.create", request.RequestId, fingerprint, orderId, token);
            if (claim.Failed)
            {
                return claim.Error;
            }

            if (claim.Value.Replayed)
            {
                return claim.Value.SubjectId;
            }

            await ledger.LockBasketAsync(matchId, userId, token);
            await ledger.LockMatchAsync(matchId, token);
            return await PlaceAsync(orderId, matchId, userId, language, seen, typed.Value, request.Acceptance, token) is { } error
                ? error
                : orderId;
        }, cancellationToken);
        return created.Failed ? created.Error : await ReadAsync(userId, created.Value, cancellationToken);
    }

    public async Task<Paged<TicketOrderInfo>> ListAsync(Guid userId, PageRequest page, CancellationToken cancellationToken)
    {
        var orders = await descriptions.Orders
            .Where(order => order.UserId == userId)
            .OrderByDescending(order => order.CreatedAt).ThenByDescending(order => order.Id)
            .ToPagedAsync(page, cancellationToken);
        return new Paged<TicketOrderInfo>(
            await descriptions.DescribeAsync(orders.Items, cancellationToken), orders.Total, orders.Page, orders.PageSize);
    }

    public async Task<Result<TicketOrderInfo>> CancelAsync(
        Guid userId, Guid orderId, CancelOrderRequest request, CancellationToken cancellationToken)
    {
        var checks = new InputChecks()
            .RequestId(request.RequestId)
            .OptionalText(request.Reason, "reason", TicketingRules.ReasonMaxLength);
        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        var cancelled = await db.ChangeSeatsAsync<bool>(async token =>
        {
            var order = await lifecycle.LockAsync(orderId, token);
            if (order is null || order.UserId != userId)
            {
                return CommonErrors.NotFound;
            }

            var claim = await requests.ClaimAsync(
                userId, "ticketOrder.cancel", request.RequestId,
                RequestIds.Fingerprint(orderId, tokens.Blind(request.Reason)), orderId, token);
            if (claim.Failed)
            {
                return claim.Error;
            }

            if (claim.Value.Replayed)
            {
                return true;
            }

            var now = time.Now();
            var decision = TicketingRules.CustomerCancel(
                TicketingRules.EffectiveStatus(order.Status, order.PaymentDueAt, now),
                TicketingRules.CancelDeadline(order.Match.KickoffAt, order.CancelUntilHoursBefore),
                order.AwaitsAnswerAt(order.Match.KickoffAt, now),
                order.Tickets.Any(ticket => ticket.Status == TicketStatuses.Used),
                now);
            if (decision != CancelDecision.Allowed)
            {
                return decision == CancelDecision.WindowClosed
                    ? TicketingErrors.CancelWindowClosed
                    : TicketingErrors.OrderNotCancellable;
            }

            await lifecycle.CancelAsync(order, OrderActor.Customer(demo.FreeText(request.Reason)), notice: null, token);
            await ledger.TouchAsync(order.MatchId, token);
            return true;
        }, cancellationToken);
        return cancelled.Failed ? cancelled.Error : await ReadAsync(userId, orderId, cancellationToken);
    }

    /// <summary>The customer keeps the order as staff changed it; the usual cancellation rules apply again.</summary>
    public async Task<Result<TicketOrderInfo>> AcceptChangeAsync(
        Guid userId, Guid orderId, AcceptChangeRequest request, CancellationToken cancellationToken)
    {
        if (new InputChecks().RequestId(request.RequestId).Failed(out var invalid))
        {
            return invalid;
        }

        var accepted = await db.InTransactionAsync<bool>(async token =>
        {
            var order = await lifecycle.LockAsync(orderId, token);
            if (order is null || order.UserId != userId)
            {
                return CommonErrors.NotFound;
            }

            var claim = await requests.ClaimAsync(
                userId, "ticketOrder.acceptChange", request.RequestId, RequestIds.Fingerprint(orderId), orderId, token);
            if (claim.Failed)
            {
                return claim.Error;
            }

            if (claim.Value.Replayed)
            {
                return true;
            }

            if (order.Notice is not { } notice || !order.AwaitsAnswerAt(order.Match.KickoffAt, time.Now()))
            {
                return TicketingErrors.NoPendingChange;
            }

            if (request.Version is { } seen && seen != order.Version)
            {
                return CommonErrors.VersionConflict;
            }

            order.Notice = notice with { NeedsAnswer = false };
            await db.SaveChangesAsync(token);
            return true;
        }, cancellationToken);
        return accepted.Failed ? accepted.Error : await ReadAsync(userId, orderId, cancellationToken);
    }

    /// <summary>The signed content of a ticket's QR code; null unless the ticket is this user's.</summary>
    public async Task<string?> TokenAsync(Guid userId, Guid ticketId, CancellationToken cancellationToken) =>
        await db.Tickets.AnyAsync(ticket => ticket.Id == ticketId && ticket.Order.UserId == userId, cancellationToken)
            ? tokens.Create(ticketId)
            : null;

    private async Task<Error?> PlaceAsync(
        Guid orderId, Guid matchId, Guid userId, string language, SeenSummary seen, Contact typed, Acceptance? acceptance,
        CancellationToken cancellationToken)
    {
        var now = time.Now();
        var hold = await db.SeatHolds.AsNoTracking()
            .SingleOrDefaultAsync(row => row.MatchId == matchId && row.UserId == userId, cancellationToken);
        if (hold is null)
        {
            return TicketingErrors.HoldNotFound;
        }

        // A sale that closed or was paused meanwhile does not take back seats that were promised for
        // ten minutes; a cancelled match has no holds left.
        var claims = await db.SeatClaims.AsNoTracking()
            .Where(claim => claim.MatchId == matchId && claim.UserId == userId && claim.OrderId == null && claim.ExpiresAt > now)
            .OrderBy(claim => claim.Seat)
            .ToListAsync(cancellationToken);
        if (hold.ExpiresAt <= now || claims.Count == 0)
        {
            return TicketingErrors.HoldExpired;
        }

        var pricing = Pricing.Of(claims.Sum(claim => claim.PriceMinor), claims.Sum(claim => claim.FeeMinor));
        if (pricing.TotalMinor != seen.TotalMinor || !claims.Select(claim => claim.Seat).SequenceEqual(seen.Seats))
        {
            return TicketingErrors.HoldChanged.With(
                ("seats", claims.Select(claim => claim.Seat).ToArray()), ("totalMinor", pricing.TotalMinor));
        }

        // A guest's basket can move to a member who already has seats for this match.
        var policy = options.Value;
        var owned = await ledger.CountOrderedAsync(matchId, userId, now, cancellationToken);
        if (!TicketingRules.FitsLimit(claims.Count, owned, policy.MaxSeatsPerCustomer))
        {
            return TicketingErrors.TooManySeats.With(("max", policy.MaxSeatsPerCustomer), ("owned", owned));
        }

        var terms = await consents.AcceptAsync(userId, acceptance, ConsentSources.Tickets, orderId, language, cancellationToken);
        if (terms.Failed)
        {
            return terms.Error;
        }

        var match = await db.Matches.AsNoTracking().SingleAsync(row => row.Id == matchId, cancellationToken);
        var layout = await layouts.GetAsync(db, match.LayoutKey, match.LayoutVersion, cancellationToken);
        var contact = demo.Contact(typed, language);
        var dueAt = now.AddMinutes(policy.PaymentMinutes);
        var order = new TicketOrder
        {
            Id = orderId,
            Code = ReferenceCodes.New(ReferenceCodes.TicketOrder),
            MatchId = matchId,
            UserId = userId,
            Status = OrderStatuses.PendingPayment,
            ContactName = contact.Name,
            ContactPhone = contact.Phone,
            SubtotalMinor = pricing.SubtotalMinor,
            FeesMinor = pricing.FeesMinor,
            TotalMinor = pricing.TotalMinor,
            FeeRatePercent = policy.FeeRatePercent,
            CancelUntilHoursBefore = policy.CancelUntilHoursBefore,
            TermsVersion = terms.Value,
            PaymentDueAt = dueAt,
            CreatedAt = now,
        };
        order.Seats.AddRange(claims.Select(claim =>
        {
            var place = layout.Locate(claim.Seat);
            return new OrderSeat
            {
                Seat = claim.Seat,
                Block = place.Block,
                Row = place.Row,
                Number = place.Number,
                CategoryId = claim.CategoryId,
                PriceMinor = claim.PriceMinor,
                FeeMinor = claim.FeeMinor,
            };
        }));
        order.History.Add(OrderLifecycle.Created(now));
        db.TicketOrders.Add(order);
        await db.SaveChangesAsync(cancellationToken);

        if (await ledger.MoveToOrderAsync(matchId, userId, orderId, dueAt, now, cancellationToken) != claims.Count)
        {
            return TicketingErrors.HoldExpired;
        }

        await db.SeatHolds.Where(row => row.MatchId == matchId && row.UserId == userId).ExecuteDeleteAsync(cancellationToken);
        await payments.OpenAsync(PaymentSubjectKinds.Tickets, orderId, userId, pricing.TotalMinor, dueAt, cancellationToken);
        await ledger.TouchAsync(matchId, cancellationToken);
        return null;
    }

    private static bool IsSeatSet(IReadOnlyList<int>? seats) =>
        seats is { Count: > 0 } && seats.All(seat => seat >= 0) && seats.Distinct().Count() == seats.Count;

    private async Task<Result<TicketOrderInfo>> ReadAsync(Guid userId, Guid orderId, CancellationToken cancellationToken) =>
        await descriptions.FindAsync(userId, orderId, cancellationToken) is { } order ? order : CommonErrors.NotFound;

    /// <param name="Seats">In ascending order.</param>
    private sealed record SeenSummary(int[] Seats, long TotalMinor);
}
