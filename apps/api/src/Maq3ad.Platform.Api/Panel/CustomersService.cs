using Maq3ad.Platform.Api.Audit;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Panel;

/// <summary>
/// Customers as staff see them: masked in lists, opened and revealed one at a time with an audit
/// entry each. There is deliberately nothing here that returns many people's details at once.
/// A name or phone that the account does not have comes from the customer's newest booking.
/// </summary>
public sealed class CustomersService(
    PlatformDbContext db,
    AccountLifecycle lifecycle,
    IEnumerable<ICustomerFileSource> files,
    BookedContacts contacts,
    ILookupNormalizer normalizer,
    IAuditLog audit)
{
    private const string Subject = "customer";
    private const string TicketOrders = "ticketOrders";
    private const string PitchBookings = "pitchBookings";

    public async Task<Paged<PanelCustomer>> SearchAsync(CustomerSearchRequest request, CancellationToken cancellationToken)
    {
        var customers = Customers();
        if (!string.IsNullOrWhiteSpace(request.Q))
        {
            var text = CustomerSearch.TextPattern(request.Q);
            var phone = CustomerSearch.PhonePattern(request.Q);
            // The whole address or nothing, for the same reason as the phone: the list shows it masked.
            var email = normalizer.NormalizeEmail(request.Q.Trim());
            var bookedByName = contacts.UsersWhere(contact => EF.Functions.ILike(contact.Name!, text, CustomerSearch.Escape));
            var bookedByPhone = contacts.UsersWhere(contact => phone != null && EF.Functions.Like(contact.Phone!, phone));
            customers = customers.Where(user =>
                EF.Functions.ILike(user.Name!, text, CustomerSearch.Escape)
                || user.NormalizedEmail == email
                || (phone != null && EF.Functions.Like(user.PhoneNumber!, phone))
                || (string.IsNullOrEmpty(user.Name) && bookedByName.Contains(user.Id))
                || (string.IsNullOrEmpty(user.PhoneNumber) && bookedByPhone.Contains(user.Id)));
        }

        var found = await customers
            .OrderByDescending(user => user.LastSeenAt).ThenBy(user => user.Id)
            .ToPagedAsync(new PageRequest(request.Page, request.PageSize), cancellationToken);
        var ids = found.Items.Select(user => user.Id).ToList();
        var activity = await SummarizeAsync(ids, cancellationToken);
        var booked = await contacts.NewestAsync(ids, cancellationToken);
        return found.Map(user => Describe(user, booked.GetValueOrDefault(user.Id), activity.GetValueOrDefault(user.Id)));
    }

    public async Task<Result<PanelCustomerDetail>> GetAsync(Guid id, CancellationToken cancellationToken)
    {
        if (await Customers().SingleOrDefaultAsync(user => user.Id == id, cancellationToken) is not { } user)
        {
            return CommonErrors.NotFound;
        }

        await audit.RecordAsync("customer.view", Subject, id, cancellationToken: cancellationToken);
        var sections = new Dictionary<string, IReadOnlyList<object>>();
        foreach (var file in files)
        {
            sections[file.Section] = await file.ListAsync(id, cancellationToken);
        }

        var activity = await SummarizeAsync([id], cancellationToken);
        var booked = await contacts.NewestAsync([id], cancellationToken);
        var customer = Describe(user, booked.GetValueOrDefault(id), activity.GetValueOrDefault(id));
        return new PanelCustomerDetail(
            customer.Id, customer.Kind, customer.Name, customer.EmailMasked, customer.PhoneMasked,
            customer.CreatedAt, customer.Bookings, customer.LastActivityAt,
            sections.GetValueOrDefault(TicketOrders, []), sections.GetValueOrDefault(PitchBookings, []));
    }

    public async Task<Result<CustomerContactRevealed>> RevealAsync(Guid id, CancellationToken cancellationToken)
    {
        var contact = await Customers().Where(user => user.Id == id)
            .Select(user => new CustomerContactRevealed(user.Email, user.PhoneNumber))
            .SingleOrDefaultAsync(cancellationToken);
        if (contact is null)
        {
            return CommonErrors.NotFound;
        }

        if (string.IsNullOrEmpty(contact.Phone))
        {
            var booked = await contacts.NewestAsync([id], cancellationToken);
            contact = contact with { Phone = booked.GetValueOrDefault(id)?.Phone };
        }

        await audit.RecordAsync("customer.reveal", Subject, id, cancellationToken: cancellationToken);
        return contact;
    }

    /// <summary>What the customer's own "download my data" gives.</summary>
    public async Task<Result<IReadOnlyDictionary<string, object?>>> ExportAsync(Guid id, CancellationToken cancellationToken)
    {
        var export = await lifecycle.ExportAsync(id, DataRequestChannels.Staff, cancellationToken);
        if (!export.Failed)
        {
            await audit.RecordAsync("customer.export", Subject, id, cancellationToken: cancellationToken);
        }

        return export;
    }

    /// <summary>What the customer's own "delete my account" does, plus an entry saying who did it and why.</summary>
    public Task<Result> EraseAsync(Guid id, CustomerEraseRequest request, CancellationToken cancellationToken)
    {
        var checks = new InputChecks()
            .That(request.Confirm == CustomerEraseRequest.Confirmation, "confirm", FieldErrors.Invalid)
            .Text(request.Reason, "reason", max: 200, min: 3, lines: true);
        if (checks.Failed(out var invalid))
        {
            return Task.FromResult<Result>(invalid);
        }

        return db.InTransactionAsync(async token =>
        {
            var person = await Customers().Where(user => user.Id == id)
                .Select(user => new { user.Name, user.Email, user.PhoneNumber })
                .SingleOrDefaultAsync(token);
            if (person is null)
            {
                return CommonErrors.NotFound;
            }

            // Read before they are gone: the reason may name the person the way a booking did.
            var given = await contacts.EverythingOfAsync(id, token);
            var erased = await lifecycle.EraseAsync(id, DataRequestChannels.Staff, token);
            if (erased.Failed)
            {
                return erased;
            }

            var reason = ReasonText.WithoutPerson(request.Reason, [person.Name, person.Email, person.PhoneNumber, .. given]);
            await audit.RecordAsync("customer.erase", Subject, id, summary: reason, cancellationToken: token);
            return Result.Ok;
        }, cancellationToken);
    }

    /// <summary>Everyone who still is somebody: not erased, and not a guest who became a member.</summary>
    private IQueryable<AppUser> Customers() => db.Users.AsNoTracking().Where(user =>
        (user.Kind == UserKinds.Guest || user.Kind == UserKinds.Member)
        && user.ErasedAt == null
        && user.MergedIntoId == null);

    private async Task<Dictionary<Guid, CustomerActivity>> SummarizeAsync(
        IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken)
    {
        var summaries = new List<IReadOnlyDictionary<Guid, CustomerActivity>>();
        foreach (var file in files)
        {
            summaries.Add(await file.SummarizeAsync(ids, cancellationToken));
        }

        return CustomerActivities.Combine(summaries);
    }

    private static PanelCustomer Describe(AppUser user, BookedContact? booked, CustomerActivity? activity) => new(
        user.Id, user.Kind,
        string.IsNullOrEmpty(user.Name) ? booked?.Name : user.Name,
        ContactMask.Email(user.Email),
        ContactMask.Phone(string.IsNullOrEmpty(user.PhoneNumber) ? booked?.Phone : user.PhoneNumber),
        user.CreatedAt, activity?.Bookings ?? 0, CustomerActivities.Latest(user.LastSeenAt, activity?.LastActivityAt));
}

/// <summary>Adds up what the domains say about the same customers.</summary>
internal static class CustomerActivities
{
    public static Dictionary<Guid, CustomerActivity> Combine(IEnumerable<IReadOnlyDictionary<Guid, CustomerActivity>> parts)
    {
        var total = new Dictionary<Guid, CustomerActivity>();
        foreach (var (id, activity) in parts.SelectMany(part => part))
        {
            total[id] = total.TryGetValue(id, out var known)
                ? new CustomerActivity(known.Bookings + activity.Bookings, Latest(known.LastActivityAt, activity.LastActivityAt))
                : activity;
        }

        return total;
    }

    public static DateTimeOffset? Latest(DateTimeOffset? first, DateTimeOffset? second) =>
        first is null ? second : second is null || first > second ? first : second;
}
