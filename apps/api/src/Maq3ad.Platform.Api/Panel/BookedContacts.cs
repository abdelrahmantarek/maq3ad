using System.Linq.Expressions;
using Maq3ad.Platform.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Panel;

/// <summary>The name and phone on one order or booking.</summary>
public sealed class BookedContact
{
    /// <summary>Never null here; it is in the table of the bookings, where walk-ins have no account.</summary>
    public Guid? UserId { get; init; }

    public Guid BookingId { get; init; }

    public DateTimeOffset CreatedAt { get; init; }

    public string? Name { get; init; }

    public string? Phone { get; init; }
}

/// <summary>
/// What customers called themselves when they booked. A guest's account has no name and no phone: they
/// stay on the order or the booking they were typed for. Without them staff could not find the person
/// who asks for a copy of their data, or to be erased. Reads only; the domains own their tables.
/// </summary>
public sealed class BookedContacts(PlatformDbContext db)
{
    /// <summary>The newest one of each of these customers. Who never booked, or was erased, is missing.</summary>
    public Task<Dictionary<Guid, BookedContact>> NewestAsync(IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken) =>
        Newest(All().Where(contact => contact.UserId != null && userIds.Contains(contact.UserId.Value)))
            .ToDictionaryAsync(contact => contact.UserId!.Value, cancellationToken);

    /// <summary>
    /// The customers whose newest contact is like this, to be used inside a query. Older ones do not
    /// count: the list shows the newest, and a search must not tell more than the list.
    /// </summary>
    public IQueryable<Guid> UsersWhere(Expression<Func<BookedContact, bool>> condition) =>
        Newest(All()).Where(condition).Select(contact => contact.UserId!.Value);

    /// <summary>Every name and phone the customer ever gave and that is still stored.</summary>
    public async Task<IReadOnlyList<string?>> EverythingOfAsync(Guid userId, CancellationToken cancellationToken)
    {
        var given = await All().Where(contact => contact.UserId == userId)
            .Select(contact => new { contact.Name, contact.Phone }).Distinct().ToListAsync(cancellationToken);
        return [.. given.SelectMany(contact => new[] { contact.Name, contact.Phone })];
    }

    // Without the comparison with null the query also asks for "both are null", and then no index helps.
    private static IQueryable<BookedContact> Newest(IQueryable<BookedContact> contacts) => contacts.Where(contact => !contacts.Any(newer =>
        newer.UserId != null && newer.UserId == contact.UserId
        && (newer.CreatedAt > contact.CreatedAt
            || (newer.CreatedAt == contact.CreatedAt && newer.BookingId.CompareTo(contact.BookingId) > 0))));

    /// <summary>Erased and expired contacts are empty in the tables and do not appear here.</summary>
    private IQueryable<BookedContact> All() =>
        db.TicketOrders.Where(order => order.ContactName != null || order.ContactPhone != null)
            .Select(order => new BookedContact
            {
                UserId = order.UserId,
                BookingId = order.Id,
                CreatedAt = order.CreatedAt,
                Name = order.ContactName,
                Phone = order.ContactPhone,
            })
            .Concat(db.PitchBookings
                .Where(booking => booking.CustomerId != null && (booking.ContactName != null || booking.ContactPhone != null))
                .Select(booking => new BookedContact
                {
                    UserId = booking.CustomerId,
                    BookingId = booking.Id,
                    CreatedAt = booking.CreatedAt,
                    Name = booking.ContactName,
                    Phone = booking.ContactPhone,
                }));
}
