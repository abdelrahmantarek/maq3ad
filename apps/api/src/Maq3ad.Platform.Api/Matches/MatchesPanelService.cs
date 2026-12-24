using System.Globalization;
using Maq3ad.Platform.Api.Audit;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Site;
using Maq3ad.Platform.Api.Ticketing;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Matches;

/// <summary>What staff do with matches: plan them, change them, stop their sales, call them off.</summary>
public sealed class MatchesPanelService(
    PlatformDbContext db,
    MatchesService matches,
    SeatLedger ledger,
    OrderLifecycle orders,
    IRequestLedger requests,
    IAuditLog audit,
    ISiteCache site,
    ICurrentUser current,
    TimeProvider time)
{
    private const string Subject = "match";
    private const int RoundMaxLength = 80;
    private const int OrdersPerBatch = 200;

    /// <summary>All matches that pass the filter, past ones included, ordered by kick-off.</summary>
    public async Task<Result<Paged<PanelMatch>>> ListAsync(MatchQuery query, CancellationToken cancellationToken)
    {
        var now = time.Now();
        var filtered = MatchesService.Filter(matches.Catalogue, query, now);
        return filtered.Failed
            ? filtered.Error
            : await matches.PageAsync(filtered.Value, query, (match, seats) => Describe(match, seats, now), now, cancellationToken);
    }

    public async Task<Result<PanelMatch>> FindAsync(Guid matchId, CancellationToken cancellationToken)
    {
        var match = await matches.Catalogue.SingleOrDefaultAsync(row => row.Id == matchId, cancellationToken);
        return match is null
            ? CommonErrors.NotFound
            : Describe(match, await matches.SeatsOfAsync(matchId, cancellationToken), time.Now());
    }

    public async Task<Result<PanelMatch>> CreateAsync(NewMatchRequest request, CancellationToken cancellationToken)
    {
        var now = time.Now();
        var checks = new InputChecks()
            .That(request.CompetitionId is not null, "competitionId", FieldErrors.Required)
            .That(request.HomeTeamId is not null, "homeTeamId", FieldErrors.Required)
            .That(request.AwayTeamId is not null, "awayTeamId", FieldErrors.Required)
            .That(request.AwayTeamId != request.HomeTeamId, "awayTeamId", FieldErrors.Invalid)
            .That(request.StadiumId is not null, "stadiumId", FieldErrors.Required)
            .That(request.KickoffAt is not null, "kickoffAt", FieldErrors.Required)
            .That(MatchesRules.IsPlannable(request.KickoffAt ?? now, now), "kickoffAt", FieldErrors.OutOfRange)
            .That(request.Prices is { Count: > 0 }, "prices", FieldErrors.Required);
        if (request.Round is { } round)
        {
            checks.Text(round.Ar, "round.ar", RoundMaxLength).Text(round.En, "round.en", RoundMaxLength);
        }

        if (CheckPrices(checks, request.Prices).Failed(out var invalid))
        {
            return invalid;
        }

        var matchId = Guid.CreateVersion7(now);
        var created = await db.InTransactionAsync(token => PlanAsync(matchId, request, now, token), cancellationToken);
        return created.Failed ? created.Error : await FindAsync(matchId, cancellationToken);
    }

    /// <summary>
    /// Changes a match that is still to come. Moving the kick-off tells every customer with a live
    /// order and lets them cancel for a full refund; new prices only apply to seats taken from now on.
    /// </summary>
    public async Task<Result<PanelMatch>> UpdateAsync(Guid matchId, MatchChanges changes, CancellationToken cancellationToken)
    {
        var checks = new InputChecks()
            .That(changes.Version is not null, "version", FieldErrors.Required)
            .OptionalText(changes.Reason, "reason", TicketingRules.ReasonMaxLength, lines: true);
        if (CheckPrices(checks, changes.Prices).Failed(out var invalid))
        {
            return invalid;
        }

        var updated = await db.ChangeSeatsAsync<bool>(
            async token => await ChangeAsync(matchId, changes, token) is { } error ? error : true, cancellationToken);
        return updated.Failed ? updated.Error : await FindAsync(matchId, cancellationToken);
    }

    /// <summary>Calls the match off. Every live order is cancelled and what was paid goes back in full.</summary>
    public async Task<Result<PanelMatch>> CancelAsync(
        Guid matchId, CancelMatchRequest request, CancellationToken cancellationToken)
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
            if (await LockAsync(matchId, token) is not { } match)
            {
                return CommonErrors.NotFound;
            }

            var claim = await requests.ClaimAsync(
                current.RequiredId, "match.cancel", request.RequestId, RequestIds.Fingerprint(matchId, reason), matchId, token);
            if (claim.Failed)
            {
                return claim.Error;
            }

            if (claim.Value.Replayed)
            {
                return true;
            }

            if (match.Version != request.Version)
            {
                return CommonErrors.VersionConflict;
            }

            var now = time.Now();
            if (!MatchesRules.IsEditable(match.Timeline, now))
            {
                return MatchesErrors.NotEditable;
            }

            match.CancelledAt = now;
            match.CancelReason = reason;
            await db.SaveChangesAsync(token);

            var (count, refunded) = await CancelOrdersAsync(matchId, reason, now, token);
            await db.SeatHolds.Where(hold => hold.MatchId == matchId).ExecuteDeleteAsync(token);
            await ledger.ReleaseMatchAsync(matchId, token);
            await audit.RecordAsync(
                "match.cancel", Subject, matchId, summary: $"{count} orders, {Money.Text(refunded)} refunded", cancellationToken: token);
            RefreshSite(match);
            await ledger.TouchAsync(matchId, token);
            return true;
        }, cancellationToken);
        return cancelled.Failed ? cancelled.Error : await FindAsync(matchId, cancellationToken);
    }

    private async Task<Result> PlanAsync(Guid matchId, NewMatchRequest request, DateTimeOffset now, CancellationToken cancellationToken)
    {
        await LockProgrammeAsync(cancellationToken);
        var stadium = await db.Stadiums.AsNoTracking().Include(row => row.Layout).ThenInclude(layout => layout.Categories)
            .SingleOrDefaultAsync(row => row.Id == request.StadiumId, cancellationToken);
        var teams = await db.Teams.AsNoTracking()
            .Where(team => team.Id == request.HomeTeamId || team.Id == request.AwayTeamId)
            .ToDictionaryAsync(team => team.Id, cancellationToken);
        var checks = new InputChecks()
            .That(await db.Competitions.AnyAsync(row => row.Id == request.CompetitionId, cancellationToken), "competitionId", FieldErrors.Invalid)
            .That(teams.ContainsKey(request.HomeTeamId!.Value), "homeTeamId", FieldErrors.Invalid)
            .That(teams.ContainsKey(request.AwayTeamId!.Value), "awayTeamId", FieldErrors.Invalid)
            .That(stadium is not null, "stadiumId", FieldErrors.Invalid);
        var kickoffAt = MatchesRules.WholeSeconds(request.KickoffAt!.Value);
        var salesOpenAt = MatchesRules.WholeSeconds(request.SalesOpenAt ?? now);
        var salesCloseAt = MatchesRules.WholeSeconds(
            request.SalesCloseAt ?? MatchesRules.DefaultSalesClose(kickoffAt, salesOpenAt));
        CheckWindow(checks, kickoffAt, salesOpenAt, salesCloseAt, request.SalesCloseAt is not null);
        CheckCategories(checks, stadium?.Layout, request.Prices);
        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        if (await IsBusyAsync(stadium!.Id, kickoffAt, matchId, cancellationToken))
        {
            return MatchesErrors.StadiumBusy;
        }

        var slug = $"{teams[request.HomeTeamId.Value].Slug}-v-{teams[request.AwayTeamId.Value].Slug}";
        var match = new Match
        {
            Id = matchId,
            Slug = await FreeSlugAsync(slug, cancellationToken),
            CompetitionId = request.CompetitionId!.Value,
            Round = request.Round is { } round ? new Localized(round.Ar.Trim(), round.En.Trim()) : null,
            HomeTeamId = request.HomeTeamId.Value,
            AwayTeamId = request.AwayTeamId.Value,
            StadiumId = stadium.Id,
            LayoutKey = stadium.LayoutKey,
            LayoutVersion = stadium.LayoutVersion,
            SeatCount = stadium.Layout.SeatCount,
            KickoffAt = kickoffAt,
            SalesOpenAt = salesOpenAt,
            SalesCloseAt = salesCloseAt,
            CreatedAt = now,
        };
        match.Prices.AddRange(request.Prices!.Select(price =>
            new MatchPrice { CategoryId = price.CategoryId!.Value, PriceMinor = price.PriceMinor!.Value }));
        db.Matches.Add(match);
        db.SeatRevisions.Add(new SeatRevision { MatchId = matchId });
        await db.SaveChangesAsync(cancellationToken);
        await audit.RecordAsync("match.create", Subject, matchId, summary: Text(kickoffAt), cancellationToken: cancellationToken);
        RefreshSite(match);
        return Result.Ok;
    }

    private async Task<Error?> ChangeAsync(Guid matchId, MatchChanges changes, CancellationToken cancellationToken)
    {
        if (changes.KickoffAt is not null)
        {
            await LockProgrammeAsync(cancellationToken);
        }

        if (await LockAsync(matchId, cancellationToken) is not { } match)
        {
            return CommonErrors.NotFound;
        }

        if (match.Version != changes.Version)
        {
            return CommonErrors.VersionConflict;
        }

        var now = time.Now();
        if (!MatchesRules.IsEditable(match.Timeline, now))
        {
            return MatchesErrors.NotEditable;
        }

        var previous = match.KickoffAt;
        var kickoffAt = MatchesRules.WholeSeconds(changes.KickoffAt ?? previous);
        var moved = kickoffAt != previous;
        var salesOpenAt = MatchesRules.WholeSeconds(changes.SalesOpenAt ?? match.SalesOpenAt);
        var salesCloseAt = MatchesRules.WholeSeconds(changes.SalesCloseAt ?? match.SalesCloseAt + (kickoffAt - previous));
        // The match keeps the layout it was planned with, whatever became of the stadium since.
        var layout = await db.StadiumLayoutVersions.AsNoTracking().Include(row => row.Categories)
            .SingleAsync(row => row.Key == match.LayoutKey && row.Version == match.LayoutVersion, cancellationToken);
        var checks = new InputChecks()
            .That(!moved || MatchesRules.IsPlannable(kickoffAt, now), "kickoffAt", FieldErrors.OutOfRange)
            .That(!moved || !string.IsNullOrWhiteSpace(changes.Reason), "reason", FieldErrors.Required);
        CheckWindow(checks, kickoffAt, salesOpenAt, salesCloseAt, changes.SalesOpenAt is null);
        CheckCategories(checks, layout, changes.Prices);
        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        if (moved && await IsBusyAsync(match.StadiumId, kickoffAt, matchId, cancellationToken))
        {
            return MatchesErrors.StadiumBusy;
        }

        var facts = new List<string>();
        Note(facts, "kick-off", previous, kickoffAt);
        Note(facts, "sales open", match.SalesOpenAt, salesOpenAt);
        Note(facts, "sales close", match.SalesCloseAt, salesCloseAt);
        var paused = changes.SalesPaused ?? match.SalesPaused;
        var pauseChanged = paused != match.SalesPaused;
        if (pauseChanged)
        {
            facts.Add(paused ? "sales paused" : "sales resumed");
        }

        match.KickoffAt = kickoffAt;
        match.SalesOpenAt = salesOpenAt;
        match.SalesCloseAt = salesCloseAt;
        match.SalesPaused = paused;
        var repriced = SetPrices(match, changes.Prices);
        if (repriced.Count > 0)
        {
            // Prices are rows of their own; the match has to count as changed as well.
            db.Entry(match).Property(row => row.Version).IsModified = true;
            facts.AddRange(repriced);
        }

        await db.SaveChangesAsync(cancellationToken);
        if (moved)
        {
            await NotifyOrdersAsync(matchId, previous, kickoffAt, changes.Reason!.Trim(), now, cancellationToken);
        }

        if (facts.Count > 0)
        {
            var action = moved ? "match.reschedule"
                : pauseChanged ? paused ? "match.pauseSales" : "match.resumeSales"
                : "match.update";
            await audit.RecordAsync(action, Subject, matchId, summary: Shorten(string.Join("; ", facts)), cancellationToken: cancellationToken);
            RefreshSite(match);
        }

        if (repriced.Count > 0)
        {
            // A category that got its first price is on sale from now on.
            await ledger.TouchAsync(matchId, cancellationToken);
        }

        return null;
    }

    private void RefreshSite(Match match) => site.Invalidate(SiteCacheTags.Matches, SiteCacheTags.Match(match.Slug));

    /// <summary>
    /// Only one member of staff plans or moves a match at a time, so that two of them cannot give
    /// the same evening or the same address to two matches.
    /// </summary>
    private Task LockProgrammeAsync(CancellationToken cancellationToken) =>
        db.Database.ExecuteSqlAsync($"SELECT pg_advisory_xact_lock(hashtextextended('matches:programme', 0))", cancellationToken);

    /// <summary>Waits for customers who are taking seats at this moment, then keeps new ones out.</summary>
    private async Task<Match?> LockAsync(Guid matchId, CancellationToken cancellationToken)
    {
        await db.Database.ExecuteSqlAsync(
            $"""SELECT 1 FROM platform."Matches" WHERE "Id" = {matchId} FOR UPDATE""", cancellationToken);
        return await db.Matches.Include(match => match.Prices).SingleOrDefaultAsync(match => match.Id == matchId, cancellationToken);
    }

    private Task<bool> IsBusyAsync(Guid stadiumId, DateTimeOffset kickoffAt, Guid exceptId, CancellationToken cancellationToken)
    {
        var from = kickoffAt.AddMinutes(-MatchesRules.MatchMinutes);
        var to = kickoffAt.AddMinutes(MatchesRules.MatchMinutes);
        return db.Matches.AnyAsync(
            match => match.StadiumId == stadiumId && match.Id != exceptId && match.CancelledAt == null
                && match.KickoffAt > from && match.KickoffAt < to,
            cancellationToken);
    }

    private async Task<string> FreeSlugAsync(string slug, CancellationToken cancellationToken)
    {
        var taken = await db.Matches.Where(match => match.Slug.StartsWith(slug)).Select(match => match.Slug).ToListAsync(cancellationToken);
        return MatchesRules.FreeSlug(slug, taken.ToHashSet());
    }

    /// <summary>Tells every customer with a live order that the match moved.</summary>
    private async Task NotifyOrdersAsync(
        Guid matchId, DateTimeOffset previous, DateTimeOffset kickoffAt, string reason, DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        foreach (var batch in (await orders.LockLiveOrdersAsync(matchId, cancellationToken)).Chunk(OrdersPerBatch))
        {
            foreach (var order in await db.TicketOrders.Where(row => batch.Contains(row.Id)).ToListAsync(cancellationToken))
            {
                if (TicketingRules.EffectiveStatus(order.Status, order.PaymentDueAt, now) == OrderStatuses.Expired)
                {
                    continue;
                }

                order.Notice = OrderNotices.Rescheduled(order.Notice, previous, kickoffAt, reason, now);
            }

            await db.SaveChangesAsync(cancellationToken);
            db.ChangeTracker.Clear();
        }
    }

    private async Task<(int Orders, long RefundedMinor)> CancelOrdersAsync(
        Guid matchId, string reason, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var actor = OrderActor.Staff(current.RequiredId, reason);
        var (count, refunded) = (0, 0L);
        foreach (var orderId in await orders.LockLiveOrdersAsync(matchId, cancellationToken))
        {
            var order = (await orders.LockAsync(orderId, cancellationToken))!;
            if (TicketingRules.EffectiveStatus(order.Status, order.PaymentDueAt, now) == OrderStatuses.Expired)
            {
                await orders.ExpireAsync(order, cancellationToken);
            }
            else
            {
                await orders.CancelAsync(order, actor, OrderNotices.MatchCancelled(reason, now), cancellationToken);
                count++;
                refunded += order.RefundedMinor ?? 0;
            }

            db.ChangeTracker.Clear();
        }

        return (count, refunded);
    }

    private PanelMatch Describe(Match match, SeatSnapshot seats, DateTimeOffset now) => new(
        matches.Summarize(match, seats, now), matches.Categories(match, seats, now), match.SalesPaused, seats.Sold,
        seats.Held(now), seats.RevenueMinor, match.Version);

    private static InputChecks CheckPrices(InputChecks checks, IReadOnlyList<PriceInput>? prices)
    {
        if (prices is null)
        {
            return checks;
        }

        for (var i = 0; i < prices.Count; i++)
        {
            checks
                .That(prices[i]?.CategoryId is not null, $"prices[{i}].categoryId", FieldErrors.Required)
                .That(prices[i]?.PriceMinor is not null, $"prices[{i}].priceMinor", FieldErrors.Required)
                .That(MatchesRules.IsValidPrice(prices[i]?.PriceMinor ?? 1), $"prices[{i}].priceMinor", FieldErrors.OutOfRange);
        }

        return checks.That(prices.DistinctBy(price => price?.CategoryId).Count() == prices.Count, "prices", FieldErrors.Invalid);
    }

    private static void CheckCategories(InputChecks checks, StadiumLayoutVersion? layout, IReadOnlyList<PriceInput>? prices)
    {
        for (var i = 0; layout is not null && i < (prices?.Count ?? 0); i++)
        {
            checks.That(
                layout.Categories.Any(category => category.CategoryId == prices![i].CategoryId), $"prices[{i}].categoryId", FieldErrors.Invalid);
        }
    }

    private static void CheckWindow(
        InputChecks checks, DateTimeOffset kickoffAt, DateTimeOffset salesOpenAt, DateTimeOffset salesCloseAt, bool blameClose) =>
        checks.That(
            MatchesRules.IsValidWindow(kickoffAt, salesOpenAt, salesCloseAt), blameClose ? "salesCloseAt" : "salesOpenAt", FieldErrors.OutOfRange);

    private static List<string> SetPrices(Match match, IReadOnlyList<PriceInput>? prices)
    {
        var changed = new List<string>();
        foreach (var input in prices ?? [])
        {
            var (categoryId, priceMinor) = (input.CategoryId!.Value, input.PriceMinor!.Value);
            var price = match.Prices.SingleOrDefault(row => row.CategoryId == categoryId);
            if (price?.PriceMinor == priceMinor)
            {
                continue;
            }

            changed.Add($"category {categoryId}: {(price is null ? "none" : Money.Text(price.PriceMinor))} to {Money.Text(priceMinor)}");
            if (price is null)
            {
                match.Prices.Add(new MatchPrice { CategoryId = categoryId, PriceMinor = priceMinor });
            }
            else
            {
                price.PriceMinor = priceMinor;
            }
        }

        return changed;
    }

    private static void Note(List<string> facts, string what, DateTimeOffset from, DateTimeOffset to)
    {
        if (from != to)
        {
            facts.Add($"{what} {Text(from)} to {Text(to)}");
        }
    }

    private static string Text(DateTimeOffset instant) =>
        instant.UtcDateTime.ToString("yyyy-MM-dd HH:mm'Z'", CultureInfo.InvariantCulture);

    private static string Shorten(string text) => text.Length <= 300 ? text : $"{text[..297]}...";
}
