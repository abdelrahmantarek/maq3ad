using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Errors;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Schedule;

/// <summary>Merges the bookings of every domain into one list per customer.</summary>
public sealed class ScheduleService(
    IEnumerable<IScheduleSource> sources, ICurrentUser current, TimeProvider time, IOptions<PlatformOptions> platform)
{
    /// <summary>A finished booking stays in a subscribed calendar this long instead of vanishing at the final whistle.</summary>
    private static readonly TimeSpan CalendarHistory = TimeSpan.FromDays(30);

    private static readonly string[] Unpaid = [ScheduleStatuses.Held, ScheduleStatuses.PendingPayment];

    private static readonly string[] MayBeUpcoming =
        [ScheduleStatuses.Held, ScheduleStatuses.PendingPayment, ScheduleStatuses.Confirmed, ScheduleStatuses.Cancelled];

    /// <summary>
    /// <c>upcoming</c> (the default) is what has not ended and still needs the customer's attention:
    /// holds, confirmed bookings, and bookings that staff called off, so that nobody travels for
    /// nothing. <c>past</c> is everything else. The days are inclusive, in the platform's time zone.
    /// </summary>
    public async Task<Result<SchedulePage>> ListAsync(
        DateOnly? from, DateOnly? to, string? scope, PageRequest page, CancellationToken cancellationToken)
    {
        if (Check(scope, from, to) is { } invalid)
        {
            return invalid;
        }

        var now = time.Now();
        var zone = ZonedTime.Zone(platform.Value.TimeZone);
        var filter = new ScheduleFilter(
            EndsAfter: from is { } first ? ZonedTime.StartOfDay(first, zone) : null,
            StartsBefore: to is { } last ? ZonedTime.EndOfDay(last, zone) : null);
        var items = (scope ?? ScheduleScopes.Upcoming) switch
        {
            ScheduleScopes.All => await ReadAsync(filter, cancellationToken),
            ScheduleScopes.Past => (await ReadAsync(filter, cancellationToken)).Where(item => !IsUpcoming(item, now)).Reverse(),
            _ => (await ReadAsync(
                filter with { Statuses = MayBeUpcoming, EndsAfter = filter.EndsAfter > now ? filter.EndsAfter : now },
                cancellationToken)).Where(item => IsUpcoming(item, now)),
        };
        var paged = items.ToList().ToPaged(page);
        return new SchedulePage(paged.Items, paged.Total, paged.Page, paged.PageSize, now);
    }

    /// <summary>The next confirmed booking that has not started: what a countdown counts to.</summary>
    public async Task<NextScheduleItem> NextAsync(CancellationToken cancellationToken)
    {
        var now = time.Now();
        var confirmed = await ReadAsync(new ScheduleFilter([ScheduleStatuses.Confirmed], EndsAfter: now), cancellationToken);
        return new NextScheduleItem(confirmed.FirstOrDefault(item => item.StartsAt > now), now);
    }

    /// <summary>What still waits for payment, the most urgent first.</summary>
    public async Task<PendingScheduleItems> PendingAsync(CancellationToken cancellationToken)
    {
        var now = time.Now();
        var unpaid = await ReadAsync(new ScheduleFilter(Unpaid), cancellationToken);
        return new PendingScheduleItems([.. unpaid.Where(item => item.DeadlineAt > now).OrderBy(item => item.DeadlineAt)], now);
    }

    /// <summary>The upcoming confirmed bookings, for a file to download.</summary>
    public async Task<IReadOnlyList<ScheduleItem>> ConfirmedAsync(CancellationToken cancellationToken) =>
        await ReadAsync(new ScheduleFilter([ScheduleStatuses.Confirmed], EndsAfter: time.Now()), cancellationToken);

    /// <summary>The confirmed and recently finished bookings of a subscription's owner.</summary>
    public async Task<IReadOnlyList<ScheduleItem>> SubscribedAsync(Guid userId, CancellationToken cancellationToken) =>
        await ReadAsync(
            userId,
            new ScheduleFilter([ScheduleStatuses.Confirmed, ScheduleStatuses.Completed], EndsAfter: time.Now() - CalendarHistory),
            cancellationToken);

    public async Task<ScheduleItem?> FindAsync(string kind, Guid id, CancellationToken cancellationToken) =>
        sources.FirstOrDefault(source => source.Kind == kind) is { } source
            ? await source.FindAsync(current.RequiredId, id, cancellationToken)
            : null;

    private static bool IsUpcoming(ScheduleItem item, DateTimeOffset now) => item.EndsAt > now && item.Status switch
    {
        ScheduleStatuses.Held or ScheduleStatuses.PendingPayment or ScheduleStatuses.Confirmed => true,
        ScheduleStatuses.Cancelled => item.Notice is ChangeNoticeKinds.CancelledByStaff or ChangeNoticeKinds.MatchCancelled,
        _ => false,
    };

    private static Error? Check(string? scope, DateOnly? from, DateOnly? to)
    {
        var checks = new InputChecks()
            .That(scope is null or ScheduleScopes.Upcoming or ScheduleScopes.Past or ScheduleScopes.All, "scope", FieldErrors.Invalid)
            .That(from is null || to is null || from <= to, "to", FieldErrors.OutOfRange)
            .That(to is null || to < DateOnly.MaxValue, "to", FieldErrors.OutOfRange)
            .That(from is null || from > DateOnly.MinValue, "from", FieldErrors.OutOfRange);
        return checks.Failed(out var invalid) ? invalid : null;
    }

    private Task<List<ScheduleItem>> ReadAsync(ScheduleFilter filter, CancellationToken cancellationToken) =>
        ReadAsync(current.RequiredId, filter, cancellationToken);

    /// <summary>Everything that passes the filter, by start. One source after the other: they share a connection.</summary>
    private async Task<List<ScheduleItem>> ReadAsync(Guid userId, ScheduleFilter filter, CancellationToken cancellationToken)
    {
        var items = new List<ScheduleItem>();
        foreach (var source in sources)
        {
            items.AddRange(await source.ListAsync(userId, filter, cancellationToken));
        }

        return [.. items.OrderBy(item => item.StartsAt).ThenBy(item => item.Id)];
    }
}
