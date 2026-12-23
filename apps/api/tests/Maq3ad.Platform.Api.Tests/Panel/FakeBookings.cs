using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Panel;

/// <summary>Stands in for the domains that keep bookings, so the panel is tested without them.</summary>
internal sealed class FakeBookings : ICustomerFileSource, IAccountDataSource
{
    public sealed record Booking(Guid Id, Guid CustomerId, string Code, DateTimeOffset At, bool Upcoming = false);

    public List<Booking> Rows { get; } = [];

    /// <summary>Accounts whose erasure fails, as if a domain were broken.</summary>
    public HashSet<Guid> Broken { get; } = [];

    public List<StaleCutoffs> StaleCalls { get; } = [];

    string ICustomerFileSource.Section => "pitchBookings";

    string IAccountDataSource.Section => "fakeBookings";

    public IReadOnlyCollection<Type> Covers => [];

    public static void Register(IServiceCollection services)
    {
        services.AddSingleton<FakeBookings>();
        services.AddScoped<ICustomerFileSource>(provider => provider.GetRequiredService<FakeBookings>());
        services.AddScoped<IAccountDataSource>(provider => provider.GetRequiredService<FakeBookings>());
    }

    public Task<IReadOnlyList<object>> ListAsync(Guid userId, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<object>>([.. Of(userId).Select(row => new { row.Id, row.Code })]);

    public Task<IReadOnlyDictionary<Guid, CustomerActivity>> SummarizeAsync(
        IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyDictionary<Guid, CustomerActivity>>(Rows
            .Where(row => userIds.Contains(row.CustomerId))
            .GroupBy(row => row.CustomerId)
            .ToDictionary(group => group.Key, group => new CustomerActivity(group.Count(), group.Max(row => row.At))));

    public Task<object?> ExportAsync(Guid userId, CancellationToken cancellationToken) =>
        Task.FromResult<object?>(Of(userId).Select(row => row.Code).ToList());

    public Task<IReadOnlyList<ErasurePreviewItem>> PreviewErasureAsync(Guid userId, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<ErasurePreviewItem>>(
        [
            .. Of(userId).Where(row => row.Upcoming).Select(row =>
                new ErasurePreviewItem("pitch", row.Id, row.Code, new Localized("ملعب", "Pitch"), row.At, 0)),
        ]);

    public Task EraseAsync(Erasure erasure, CancellationToken cancellationToken) => Broken.Contains(erasure.UserId)
        ? throw new InvalidOperationException("This domain is broken.")
        : Task.CompletedTask;

    public Task MergeAsync(Guid guestId, Guid memberId, CancellationToken cancellationToken) => Task.CompletedTask;

    public Task<int> EraseStaleAsync(StaleCutoffs cutoffs, CancellationToken cancellationToken)
    {
        StaleCalls.Add(cutoffs);
        return Task.FromResult(3);
    }

    private IEnumerable<Booking> Of(Guid userId) => Rows.Where(row => row.CustomerId == userId);
}
