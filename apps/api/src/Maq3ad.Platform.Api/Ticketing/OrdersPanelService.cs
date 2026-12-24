using System.Linq.Expressions;
using Maq3ad.Platform.Api.Audit;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Demo;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Payments;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Ticketing;

/// <summary>Ticket orders for staff: finding them, looking into them, correcting and cancelling them.</summary>
public sealed class OrdersPanelService(
    PlatformDbContext db,
    OrderLifecycle lifecycle,
    SeatLedger ledger,
    PaymentsService payments,
    IRequestLedger requests,
    IAuditLog audit,
    AccountLifecycle accounts,
    IDemoMode demo,
    ICurrentUser current,
    TimeProvider time)
{
    private const string Subject = "ticketOrder";
    private const int SearchMaxLength = 80;

    /// <summary>How many digits of a phone number the list shows (<see cref="Phones.Mask"/>).</summary>
    private const int ShownPhoneDigits = 4;

    /// <summary>By reference, ticket code, part of the name, or phone number; newest first.</summary>
    public async Task<Result<Paged<PanelTicketOrder>>> SearchAsync(OrderSearch search, CancellationToken cancellationToken)
    {
        var checks = new InputChecks()
            .OptionalText(search.Q, "q", SearchMaxLength)
            .That(search.Status?.All(OrderStatuses.All.Contains) ?? true, "status", FieldErrors.Invalid);
        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        var now = time.Now();
        var orders = Orders;
        if (search.MatchId is { } matchId)
        {
            orders = orders.Where(order => order.MatchId == matchId);
        }

        if (search.Status is { Count: > 0 } statuses)
        {
            orders = orders.Where(HasStatus(statuses, now));
        }

        if (!string.IsNullOrWhiteSpace(search.Q))
        {
            orders = orders.Where(Mentions(search.Q.Trim()));
        }

        var found = await orders
            .OrderByDescending(order => order.CreatedAt).ThenByDescending(order => order.Id)
            .ToPagedAsync(new PageRequest(search.Page, search.PageSize), cancellationToken);
        return found.Map(order => Summarize(order, now));
    }

    public async Task<IReadOnlyList<PanelTicketOrder>> OfCustomerAsync(Guid userId, CancellationToken cancellationToken)
    {
        var now = time.Now();
        var orders = await Orders.Where(order => order.UserId == userId)
            .OrderByDescending(order => order.CreatedAt).ThenByDescending(order => order.Id)
            .ToListAsync(cancellationToken);
        return [.. orders.Select(order => Summarize(order, now))];
    }

    public async Task<Result<PanelTicketOrderDetail>> FindAsync(Guid orderId, CancellationToken cancellationToken)
    {
        var order = await Orders.Include(row => row.Tickets).Include(row => row.History)
            .SingleOrDefaultAsync(row => row.Id == orderId, cancellationToken);
        if (order is null)
        {
            return CommonErrors.NotFound;
        }

        var staffIds = order.History.Where(entry => entry.StaffId is not null).Select(entry => entry.StaffId!.Value).Distinct().ToArray();
        var staff = await db.Users.Where(user => staffIds.Contains(user.Id))
            .ToDictionaryAsync(user => user.Id, user => user.Name, cancellationToken);
        var payment = await payments.FindAsync(PaymentSubjectKinds.Tickets, orderId, cancellationToken);
        var summary = Summarize(order, time.Now());
        return new PanelTicketOrderDetail(summary)
        {
            SeatLines = [.. order.Seats.OrderBy(seat => seat.Seat).Select(SeatLine.From)],
            Pricing = Pricing.Of(order.SubtotalMinor, order.FeesMinor),
            Payment = OrderDescriptions.PaymentOf(payment, summary.Status),
            RefundableMinor = TicketingRules.Refundable(summary.Status, order.TotalMinor, CancelDecision.Allowed),
            RefundedMinor = order.RefundedMinor,
            Tickets = OrderDescriptions.TicketsOf(order),
            UsedTickets = UsedTickets(order),
            History =
            [
                .. order.History.OrderBy(entry => entry.Id).Select(entry => new OrderHistoryEntry(
                    entry.At, entry.From, entry.To, entry.Actor,
                    entry.StaffId is { } id ? staff.GetValueOrDefault(id) : null, entry.Reason)),
            ],
        };
    }

    /// <summary>
    /// Cancels an unpaid or confirmed order at any time, with everything that was paid given back,
    /// and tells the customer why. When somebody already went in with its tickets, staff have to say
    /// that they know.
    /// </summary>
    public async Task<Result<PanelTicketOrderDetail>> CancelAsync(
        Guid orderId, StaffCancelOrderRequest request, CancellationToken cancellationToken)
    {
        var checks = new InputChecks()
            .RequestId(request.RequestId)
            .That(request.Version is not null, "version", FieldErrors.Required)
            .Text(request.Reason, "reason", TicketingRules.ReasonMaxLength, lines: true);
        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        var reason = request.Reason!.Trim();
        var cancelled = await db.ChangeSeatsAsync<bool>(async token =>
        {
            if (await lifecycle.LockAsync(orderId, token) is not { } order)
            {
                return CommonErrors.NotFound;
            }

            var staffId = current.RequiredId;
            var claim = await requests.ClaimAsync(
                staffId, "panel.ticketOrder.cancel", request.RequestId,
                RequestIds.Fingerprint(orderId, reason, request.AcknowledgeUsed == true), orderId, token);
            if (claim.Failed)
            {
                return claim.Error;
            }

            if (claim.Value.Replayed)
            {
                return true;
            }

            if (order.Version != request.Version)
            {
                return CommonErrors.VersionConflict;
            }

            var now = time.Now();
            if (TicketingRules.EffectiveStatus(order.Status, order.PaymentDueAt, now)
                is not (OrderStatuses.PendingPayment or OrderStatuses.Confirmed))
            {
                return TicketingErrors.OrderNotCancellable;
            }

            // Checking in does not change the version of the order, so this also covers a ticket that was
            // used after the panel showed the order.
            var used = UsedTickets(order);
            if (used > 0 && request.AcknowledgeUsed != true)
            {
                return TicketingErrors.TicketsUsed.With(("used", used));
            }

            await lifecycle.CancelAsync(
                order, OrderActor.Staff(staffId, reason), OrderNotices.CancelledByStaff(reason, now), token);
            await audit.RecordAsync(
                "ticketOrder.cancel", Subject, orderId, order.Code,
                $"{order.Seats.Count} seats, {Money.Text(order.RefundedMinor ?? 0)} refunded{UsedNote(used)}", token);
            await ledger.TouchAsync(order.MatchId, token);
            return true;
        }, cancellationToken);
        return cancelled.Failed ? cancelled.Error : await FindAsync(orderId, cancellationToken);
    }

    /// <summary>The whole phone number of one order. Looking at it is recorded first.</summary>
    public async Task<Result<RevealedPhone>> RevealPhoneAsync(Guid orderId, CancellationToken cancellationToken)
    {
        var order = await db.TicketOrders.AsNoTracking()
            .Where(row => row.Id == orderId)
            .Select(row => new { row.Code, row.ContactPhone })
            .SingleOrDefaultAsync(cancellationToken);
        if (order?.ContactPhone is not { } phone)
        {
            return CommonErrors.NotFound;
        }

        await audit.RecordAsync("ticketOrder.revealPhone", Subject, orderId, order.Code, cancellationToken: cancellationToken);
        return new RevealedPhone(phone);
    }

    /// <summary>
    /// Replaces a wrong name or phone number at the customer's request: the only way for somebody who
    /// bought as a guest and lost the session. Tickets and their codes stay as they are.
    /// </summary>
    public async Task<Result<PanelTicketOrderDetail>> CorrectContactAsync(
        Guid orderId, CorrectContactRequest request, string language, CancellationToken cancellationToken)
    {
        var phone = Phones.Normalize(request.Phone);
        var checks = new InputChecks()
            .Text(request.Name, "name", TicketOrder.ContactNameLength)
            .That(phone is not null, "phone", FieldErrors.InvalidPhone)
            .That(request.Version is not null, "version", FieldErrors.Required);
        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        var corrected = await db.InTransactionAsync<bool>(async token =>
        {
            if (await lifecycle.LockAsync(orderId, token) is not { } order)
            {
                return CommonErrors.NotFound;
            }

            if (order.ContactName is null)
            {
                return TicketingErrors.ContactErased;
            }

            if (order.Version != request.Version)
            {
                return CommonErrors.VersionConflict;
            }

            var contact = demo.Contact(new Contact(request.Name!.Trim(), phone!), language);
            order.ContactName = contact.Name;
            order.ContactPhone = contact.Phone;
            // Also when both were right already: an answer that differs would confirm a guessed number.
            db.Entry(order).Property(row => row.Version).IsModified = true;
            accounts.Note(DataRequestKinds.Rectification, DataRequestChannels.Staff);
            await db.SaveChangesAsync(token);
            await audit.RecordAsync("ticketOrder.correctContact", Subject, orderId, order.Code, cancellationToken: token);
            return true;
        }, cancellationToken);
        return corrected.Failed ? corrected.Error : await FindAsync(orderId, cancellationToken);
    }

    private static int UsedTickets(TicketOrder order) => order.Tickets.Count(ticket => ticket.UsedAt is not null);

    private static string UsedNote(int used) => used switch
    {
        0 => "",
        1 => ", 1 ticket already used",
        _ => $", {used} tickets already used",
    };

    private IQueryable<TicketOrder> Orders => db.TicketOrders.AsNoTracking()
        .Include(order => order.Seats)
        .Include(order => order.Match).ThenInclude(match => match.HomeTeam)
        .Include(order => order.Match).ThenInclude(match => match.AwayTeam)
        .AsSplitQuery();

    private static PanelTicketOrder Summarize(TicketOrder order, DateTimeOffset now) => new(
        order.Id,
        order.Code,
        TicketingRules.EffectiveStatus(order.Status, order.PaymentDueAt, now),
        new OrderMatch(order.MatchId, order.Match.Slug, order.Match.Title, order.Match.KickoffAt),
        order.Seats.Count,
        order.TotalMinor,
        order.ContactName is null
            ? null
            : PanelCustomerRef.From(order.UserId, new Contact(order.ContactName, order.ContactPhone ?? "")),
        order.CreatedAt,
        order.Version);

    /// <summary><see cref="TicketingRules.EffectiveStatus"/> as a query.</summary>
    private static Expression<Func<TicketOrder, bool>> HasStatus(IReadOnlyList<string> statuses, DateTimeOffset now)
    {
        var stored = statuses.Where(status => status != OrderStatuses.PendingPayment).ToArray();
        var pending = statuses.Contains(OrderStatuses.PendingPayment);
        var expired = statuses.Contains(OrderStatuses.Expired);
        return order => stored.Contains(order.Status)
            || (pending && order.Status == OrderStatuses.PendingPayment && order.PaymentDueAt > now)
            || (expired && order.Status == OrderStatuses.PendingPayment && order.PaymentDueAt <= now);
    }

    private static Expression<Func<TicketOrder, bool>> Mentions(string text)
    {
        if (ReferenceCodes.Normalize(text, ReferenceCodes.TicketOrder) is { } orderCode)
        {
            return order => order.Code == orderCode;
        }

        if (ReferenceCodes.Normalize(text, ReferenceCodes.Ticket) is { } ticketCode)
        {
            return order => order.Tickets.Any(ticket => ticket.Code == ticketCode);
        }

        var (phone, ending) = PhoneIn(text);
        const string escape = "\\";
        var pattern = $"%{text.Replace(escape, @"\\").Replace("%", @"\%").Replace("_", @"\_")}%";
        return order => (phone != null && order.ContactPhone == phone)
            || (ending != null && order.ContactPhone!.EndsWith(ending))
            || EF.Functions.ILike(order.ContactName!, pattern, escape) || EF.Functions.ILike(order.Code, pattern, escape)
            || order.Tickets.Any(ticket => EF.Functions.ILike(ticket.Code, pattern, escape));
    }

    /// <summary>
    /// The phone number that is searched for: a whole one, or exactly the digits that the list shows
    /// anyway. Matching any other part would let staff try digit after digit and so read a number
    /// without <see cref="RevealPhoneAsync"/>, which is audited.
    /// </summary>
    private static (string? Whole, string? Ending) PhoneIn(string text)
    {
        // Also "201001234567": an international number without its plus sign.
        if ((Phones.Normalize(text) ?? Phones.Normalize($"+{text}")) is { } whole)
        {
            return (whole, null);
        }

        var digits = string.Concat(text.Where(character => !char.IsWhiteSpace(character)));
        return digits.Length == ShownPhoneDigits && digits.All(char.IsDigit)
            ? (null, string.Concat(digits.Select(digit => (int)char.GetNumericValue(digit))))
            : (null, null);
    }
}
