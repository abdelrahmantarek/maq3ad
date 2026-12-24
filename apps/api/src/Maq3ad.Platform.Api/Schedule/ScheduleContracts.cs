using Maq3ad.Platform.Api.Common;

namespace Maq3ad.Platform.Api.Schedule;

/// <summary>One booking in "my schedule", whatever it is for.</summary>
/// <param name="Kind">One of <see cref="ScheduleKinds"/>.</param>
/// <param name="Id">The ticket order or pitch booking.</param>
/// <param name="Code">Its reference.</param>
/// <param name="Status">One of <see cref="ScheduleStatuses"/>.</param>
/// <param name="Title">"Oasis Falcons v Marsa Stars", or the pitch.</param>
/// <param name="Subtitle">Competition and round, or sport and facility.</param>
/// <param name="Place">Where it is.</param>
/// <param name="StartsAt">Kick-off, or the first slot.</param>
/// <param name="EndsAt">End; a match lasts 120 minutes.</param>
/// <param name="TimeZone">IANA zone of the place.</param>
/// <param name="Quantity">Tickets or slots.</param>
/// <param name="TotalMinor">What it costs, fee included.</param>
/// <param name="Currency">ISO 4217.</param>
/// <param name="DeadlineAt">Hold or payment deadline while unpaid, otherwise null.</param>
/// <param name="ConfirmedAt">
/// When it became a booking; null when it never did. It stays after a cancellation, and so tells a
/// cancelled booking from a hold that was given up.
/// </param>
/// <param name="Notice">One of <see cref="ChangeNoticeKinds"/> when staff changed it, otherwise null.</param>
/// <param name="Path">Site path without the locale: <c>/bookings/tickets/{id}</c>, <c>/bookings/pitches/{id}</c>.</param>
public sealed record ScheduleItem(
    string Kind,
    Guid Id,
    string Code,
    string Status,
    Localized Title,
    Localized Subtitle,
    SchedulePlace Place,
    DateTimeOffset StartsAt,
    DateTimeOffset EndsAt,
    string TimeZone,
    int Quantity,
    long TotalMinor,
    string Currency,
    DateTimeOffset? DeadlineAt,
    DateTimeOffset? ConfirmedAt,
    string? Notice,
    string Path);

public sealed record SchedulePlace(Localized Name, Localized City);

public static class ScheduleKinds
{
    public const string Match = "match";
    public const string Pitch = "pitch";
}

public static class ScheduleStatuses
{
    public const string Held = "held";
    public const string PendingPayment = "pendingPayment";
    public const string Confirmed = "confirmed";
    public const string Completed = "completed";
    public const string Cancelled = "cancelled";
    public const string Expired = "expired";
    public const string NoShow = "noShow";
}

public static class ScheduleScopes
{
    public const string Upcoming = "upcoming";
    public const string Past = "past";
    public const string All = "all";
}

/// <summary>A page of "my schedule", with the clock that the countdowns run against.</summary>
public sealed record SchedulePage(IReadOnlyList<ScheduleItem> Items, int Total, int Page, int PageSize, DateTimeOffset ServerTime);

public sealed record NextScheduleItem(ScheduleItem? Item, DateTimeOffset ServerTime);

public sealed record PendingScheduleItems(IReadOnlyList<ScheduleItem> Items, DateTimeOffset ServerTime);

public sealed record CalendarFeedInfo(bool Active, DateTimeOffset? CreatedAt);

public sealed record CalendarFeedLink(string Url);
