namespace Maq3ad.Platform.Api.Auth;

/// <summary>
/// A domain's part of the customer file in the staff panel. Registered scoped, one per section.
/// </summary>
public interface ICustomerFileSource
{
    /// <summary>The property of the contract's <c>PanelCustomerDetail</c>: <c>ticketOrders</c> or <c>pitchBookings</c>.</summary>
    string Section { get; }

    /// <summary>
    /// The customer's bookings as the panel's list records (<c>PanelTicketOrder</c>,
    /// <c>PanelBookingEvent</c>), newest first, with the phone masked.
    /// </summary>
    Task<IReadOnlyList<object>> ListAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>Count and latest activity per user; users without bookings may be left out.</summary>
    Task<IReadOnlyDictionary<Guid, CustomerActivity>> SummarizeAsync(
        IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken);
}

/// <param name="Bookings">Orders or bookings of any status that were at least confirmed once or await payment.</param>
/// <param name="LastActivityAt">When the latest one was created, confirmed or cancelled.</param>
public sealed record CustomerActivity(int Bookings, DateTimeOffset? LastActivityAt);
