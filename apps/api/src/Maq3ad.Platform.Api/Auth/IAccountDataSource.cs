using Maq3ad.Platform.Api.Common;

namespace Maq3ad.Platform.Api.Auth;

/// <summary>
/// A domain that stores anything about a customer. Every table with personal data belongs to
/// exactly one registered (scoped) source; mark its columns with <c>[PersonalData]</c> and a test
/// checks that a source covers them (AC-4, AC-6).
/// </summary>
public interface IAccountDataSource
{
    /// <summary>Name of the domain's part of the export, e.g. <c>ticketOrders</c>.</summary>
    string Section { get; }

    /// <summary>The entities this source exports and erases.</summary>
    IReadOnlyCollection<Type> Covers { get; }

    /// <summary>
    /// Everything stored about the user, contact details, notes and reasons included, as an object
    /// that is written as JSON. Null when there is nothing.
    /// </summary>
    Task<object?> ExportAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>The upcoming bookings an erasure would cancel now, each with what would be refunded.</summary>
    Task<IReadOnlyList<ErasurePreviewItem>> PreviewErasureAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>
    /// Cancels the user's upcoming bookings exactly as the preview said, then removes every name,
    /// phone, e-mail, note and reason from the domain's rows, history included. The bookings stay
    /// as records without a person. Runs in the transaction of the whole erasure.
    /// </summary>
    Task EraseAsync(Erasure erasure, CancellationToken cancellationToken);

    /// <summary>Moves everything a guest has to the member who just signed in. Runs in a transaction.</summary>
    Task MergeAsync(Guid guestId, Guid memberId, CancellationToken cancellationToken);

    /// <summary>
    /// Removes contact details, notes and reasons that are no longer needed, whoever they belong to:
    /// from bookings that were never paid and ended before <see cref="StaleCutoffs.UnpaidBefore"/>, and
    /// from bookings whose event ended before <see cref="StaleCutoffs.EndedBefore"/>. Returns how many
    /// bookings changed. Sources without such data return 0.
    /// </summary>
    Task<int> EraseStaleAsync(StaleCutoffs cutoffs, CancellationToken cancellationToken);
}

/// <summary>A booking that would be cancelled by erasing the account.</summary>
/// <param name="Kind"><c>match</c> or <c>pitch</c>.</param>
/// <param name="Id">The order or booking.</param>
/// <param name="Code">Its reference.</param>
/// <param name="Title">As in the schedule.</param>
/// <param name="StartsAt">When it would have started.</param>
/// <param name="RefundMinor">The full total inside the cancellation window, 0 after it or when unpaid.</param>
public sealed record ErasurePreviewItem(
    string Kind, Guid Id, string Code, Localized Title, DateTimeOffset StartsAt, long RefundMinor);

/// <param name="UserId">Whose data.</param>
/// <param name="Channel">One of <see cref="DataRequestChannels"/>: who asked for it.</param>
/// <param name="At">Now.</param>
public sealed record Erasure(Guid UserId, string Channel, DateTimeOffset At);

/// <param name="UnpaidBefore">Bookings that expired or were abandoned before this instant.</param>
/// <param name="EndedBefore">Bookings whose match or slot ended, or that were cancelled, before this instant.</param>
public sealed record StaleCutoffs(DateTimeOffset UnpaidBefore, DateTimeOffset EndedBefore);

public static class DataRequestChannels
{
    public const string Customer = "customer";
    public const string Staff = "staff";
    public const string Retention = "retention";
}
