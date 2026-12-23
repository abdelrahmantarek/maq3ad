namespace Maq3ad.Platform.Api.Schedule;

/// <summary>
/// Contributes a domain's bookings to "my schedule", the calendar and the countdown. Registered as a
/// scoped <see cref="IScheduleSource"/>, one per kind. Paging, sorting and scopes are done by the
/// schedule itself.
/// </summary>
public interface IScheduleSource
{
    /// <summary>One of <see cref="ScheduleKinds"/>.</summary>
    string Kind { get; }

    /// <summary>
    /// The user's items that pass the filter, in any order. Apply the filter in the query. An item
    /// whose deadline has passed but that has not been expired yet must already be reported as expired.
    /// </summary>
    Task<IReadOnlyList<ScheduleItem>> ListAsync(Guid userId, ScheduleFilter filter, CancellationToken cancellationToken);

    /// <summary>One item of this user, or null (also when it belongs to somebody else).</summary>
    Task<ScheduleItem?> FindAsync(Guid userId, Guid id, CancellationToken cancellationToken);
}

/// <param name="Statuses">Only these statuses; null for all.</param>
/// <param name="EndsAfter">Only items that end after this instant.</param>
/// <param name="StartsBefore">Only items that start before this instant.</param>
public sealed record ScheduleFilter(
    IReadOnlyCollection<string>? Statuses = null, DateTimeOffset? EndsAfter = null, DateTimeOffset? StartsBefore = null);
