using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Matches;
using Maq3ad.Platform.Api.Payments;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Npgsql;
using NpgsqlTypes;

namespace Maq3ad.Platform.Api.Ticketing;

/// <summary>
/// Sold seats for the season, and a few orders of the sample member and of sample guests. Most sold
/// seats are claims without an owner or an order, as if they had been sold at a counter.
/// </summary>
internal sealed class TicketingSeeder(
    PlatformDbContext db, StadiumLayouts layouts, IOptions<TicketingOptions> options, LegalTerms legal, TimeProvider time)
    : IDevelopmentSeeder
{
    /// <summary>The season's matches (by index) sample guests bought tickets for.</summary>
    private static readonly int[] GuestMatches = [0, 1, 2, 2, 3, 3, 5, 6, 6, 7, 9, 10];

    public int Order => 30;

    public async Task SeedAsync(CancellationToken cancellationToken)
    {
        if (await db.SeatClaims.AnyAsync(cancellationToken))
        {
            return;
        }

        var matches = await db.Matches.Include(match => match.Prices).OrderBy(match => match.KickoffAt).ToListAsync(cancellationToken);
        if (matches.Count != MatchesSeeder.Season.Count)
        {
            return;
        }

        await db.InTransactionAsync(async token =>
        {
            var layoutOf = new Dictionary<Guid, StadiumLayout>();
            foreach (var match in matches)
            {
                layoutOf[match.Id] = await layouts.GetAsync(db, match.LayoutKey, match.LayoutVersion, token);
            }

            var picker = new SeatPicker(layoutOf);
            await AddOrdersAsync(matches, picker, token);
            await db.SaveChangesAsync(token);
            for (var i = 0; i < matches.Count; i++)
            {
                await SellAsync(matches[i], layoutOf[matches[i].Id], MatchesSeeder.Season[i].Fill, picker, new Random(1_000 + i), token);
            }

            await db.Database.ExecuteSqlAsync($"""UPDATE platform."SeatRevisions" SET "Revision" = "Revision" + 1""", token);
            await db.Database.ExecuteSqlAsync($"""ANALYZE platform."SeatClaims" """, token);
            return Result.Ok;
        }, cancellationToken);
    }

    private async Task AddOrdersAsync(IReadOnlyList<Match> matches, SeatPicker picker, CancellationToken cancellationToken)
    {
        var now = time.Now();
        var member = await db.Users.SingleOrDefaultAsync(user => user.Email == AccountSeeder.MemberEmail, cancellationToken);
        if (member is not null)
        {
            var contact = new Contact(member.Name ?? AccountSeeder.MemberName, "+447700900100");
            AddOrder(member.Id, contact, matches[1], picker.Take(matches[1], category: 2, count: 2), now.AddDays(-12));
            AddOrder(member.Id, contact, matches[2], picker.Take(matches[2], category: 2, count: 2), now.AddDays(-6));
            AddOrder(member.Id, contact, matches[5], picker.Take(matches[5], category: 3, count: 3), now.AddDays(-3));
            AddOrder(member.Id, contact, matches[8], picker.Take(matches[8], category: 4, count: 2), now.AddDays(-4), cancelledAt: now.AddDays(-2));
        }

        for (var i = 0; i < GuestMatches.Length; i++)
        {
            var match = matches[GuestMatches[i]];
            var guest = AccountsService.NewGuest(now.AddDays(-14), Http.Languages.Arabic);
            db.Users.Add(guest);
            AddOrder(
                guest.Id, new Contact($"ضيف {i + 1}", $"+447700900{i + 101}"), match,
                picker.Take(match, category: (i % 4) + 1, count: (i % 4) + 1), match.SalesOpenAt.AddDays(1).AddMinutes(37 * i));
        }
    }

    /// <summary>A paid order; its tickets are used when the match is over, void when it was cancelled.</summary>
    private void AddOrder(
        Guid userId, Contact contact, Match match, IReadOnlyList<SeatPlace> seats, DateTimeOffset boughtAt, DateTimeOffset? cancelledAt = null)
    {
        var policy = options.Value;
        var prices = match.Prices.ToDictionary(price => price.CategoryId, price => price.PriceMinor);
        var lines = seats.Select(seat => SeatLine.From(
            seat, prices[seat.CategoryId], Money.Fee(prices[seat.CategoryId], policy.FeeRatePercent))).ToList();
        var pricing = Pricing.Of(lines.Sum(line => line.PriceMinor), lines.Sum(line => line.FeeMinor));
        var paidAt = boughtAt.AddMinutes(2);
        var over = match.KickoffAt < time.Now();
        var order = new TicketOrder
        {
            Id = Guid.CreateVersion7(boughtAt),
            Code = ReferenceCodes.New(ReferenceCodes.TicketOrder),
            MatchId = match.Id,
            UserId = userId,
            Status = cancelledAt is null ? OrderStatuses.Confirmed : OrderStatuses.Cancelled,
            ContactName = contact.Name,
            ContactPhone = contact.Phone,
            SubtotalMinor = pricing.SubtotalMinor,
            FeesMinor = pricing.FeesMinor,
            TotalMinor = pricing.TotalMinor,
            FeeRatePercent = policy.FeeRatePercent,
            CancelUntilHoursBefore = policy.CancelUntilHoursBefore,
            TermsVersion = legal.Info.TermsVersion,
            PaymentDueAt = boughtAt.AddMinutes(policy.PaymentMinutes),
            CreatedAt = boughtAt,
            ConfirmedAt = paidAt,
            CancelledAt = cancelledAt,
            RefundedMinor = cancelledAt is null ? null : pricing.TotalMinor,
        };
        order.History.Add(OrderLifecycle.Created(boughtAt));
        order.History.Add(new OrderEvent
        {
            At = paidAt, From = OrderStatuses.PendingPayment, To = OrderStatuses.Confirmed, Actor = Actors.System,
        });
        if (cancelledAt is { } at)
        {
            order.History.Add(new OrderEvent { At = at, From = OrderStatuses.Confirmed, To = OrderStatuses.Cancelled, Actor = Actors.Customer });
        }

        foreach (var line in lines)
        {
            order.Seats.Add(new OrderSeat
            {
                Seat = line.Seat,
                Block = line.Block,
                Row = line.Row,
                Number = line.Number,
                CategoryId = line.CategoryId,
                PriceMinor = line.PriceMinor,
                FeeMinor = line.FeeMinor,
            });
            order.Tickets.Add(new Ticket
            {
                Id = Guid.NewGuid(),
                Code = ReferenceCodes.New(ReferenceCodes.Ticket),
                MatchId = match.Id,
                Seat = line.Seat,
                Status = cancelledAt is not null ? TicketStatuses.Cancelled : over ? TicketStatuses.Used : TicketStatuses.Valid,
                UsedAt = over && cancelledAt is null ? match.KickoffAt.AddMinutes(-50) : null,
            });
            if (cancelledAt is null)
            {
                db.SeatClaims.Add(new SeatClaim
                {
                    MatchId = match.Id,
                    Seat = line.Seat,
                    CategoryId = line.CategoryId,
                    UserId = userId,
                    OrderId = order.Id,
                    PriceMinor = line.PriceMinor,
                    FeeMinor = line.FeeMinor,
                    ClaimedAt = paidAt,
                });
            }
        }

        db.TicketOrders.Add(order);
        db.Payments.Add(new Payment
        {
            Id = Guid.CreateVersion7(boughtAt),
            Provider = PaymentProviders.Demo,
            SubjectKind = PaymentSubjectKinds.Tickets,
            SubjectId = order.Id,
            CustomerId = userId,
            Status = cancelledAt is null ? PaymentStatuses.Succeeded : PaymentStatuses.Refunded,
            AmountMinor = pricing.TotalMinor,
            Attempts = 1,
            DueAt = order.PaymentDueAt,
            CreatedAt = boughtAt,
            SucceededAt = paidAt,
            RefundedAt = cancelledAt,
        });
    }

    /// <summary>
    /// Sells about the given share of the seats in small groups that sit together, more of them
    /// towards the end of the sale. The same seats every time.
    /// </summary>
    private async Task SellAsync(
        Match match, StadiumLayout layout, double fill, SeatPicker picker, Random random, CancellationToken cancellationToken)
    {
        if (fill <= 0)
        {
            return;
        }

        var prices = match.Prices.ToDictionary(price => price.CategoryId, price => price.PriceMinor);
        var now = time.Now();
        var lastSale = match.SalesCloseAt < now ? match.SalesCloseAt : now.AddMinutes(-5);
        var saleSeconds = (lastSale - match.SalesOpenAt).TotalSeconds;

        var connection = (NpgsqlConnection)db.Database.GetDbConnection();
        await using var import = await connection.BeginBinaryImportAsync(
            """
            COPY platform."SeatClaims" ("MatchId", "Seat", "CategoryId", "PriceMinor", "FeeMinor", "ClaimedAt")
            FROM STDIN (FORMAT BINARY)
            """, cancellationToken);
        foreach (var (rowStart, count) in layout.Rows)
        {
            for (var seat = rowStart; seat < rowStart + count;)
            {
                var together = random.Next(1, 6);
                var sold = random.NextDouble() < fill;
                var claimedAt = match.SalesOpenAt.AddSeconds(Math.Floor(saleSeconds * Math.Pow(random.NextDouble(), 0.7)));
                for (var i = 0; i < together && seat < rowStart + count; i++, seat++)
                {
                    if (!sold || picker.IsTaken(match.Id, seat))
                    {
                        continue;
                    }

                    var category = layout.CategoryOf(seat);
                    await import.StartRowAsync(cancellationToken);
                    await import.WriteAsync(match.Id, NpgsqlDbType.Uuid, cancellationToken);
                    await import.WriteAsync(seat, NpgsqlDbType.Integer, cancellationToken);
                    await import.WriteAsync(category, NpgsqlDbType.Integer, cancellationToken);
                    await import.WriteAsync(prices[category], NpgsqlDbType.Bigint, cancellationToken);
                    await import.WriteAsync(Money.Fee(prices[category], options.Value.FeeRatePercent), NpgsqlDbType.Bigint, cancellationToken);
                    await import.WriteAsync(claimedAt, NpgsqlDbType.TimestampTz, cancellationToken);
                }
            }
        }

        await import.CompleteAsync(cancellationToken);
    }

    /// <summary>Hands out seats next to each other, from the middle row of a block of the category.</summary>
    private sealed class SeatPicker(IReadOnlyDictionary<Guid, StadiumLayout> layoutOf)
    {
        private readonly HashSet<(Guid MatchId, int Seat)> _taken = [];

        public bool IsTaken(Guid matchId, int seat) => _taken.Contains((matchId, seat));

        public IReadOnlyList<SeatPlace> Take(Match match, int category, int count)
        {
            var layout = layoutOf[match.Id];
            var rows = layout.Rows.Where(row => layout.CategoryOf(row.SeatStart) == category).ToList();
            for (var i = rows.Count / 2; i < rows.Count; i++)
            {
                var first = rows[i].SeatStart + 2;
                var seats = Enumerable.Range(first, count).ToList();
                if (count + 2 > rows[i].Count || seats.Any(seat => IsTaken(match.Id, seat)))
                {
                    continue;
                }

                seats.ForEach(seat => _taken.Add((match.Id, seat)));
                return [.. seats.Select(layout.Locate)];
            }

            throw new InvalidOperationException($"Category {category} has no {count} seats together.");
        }
    }
}
