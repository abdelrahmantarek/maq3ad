namespace Maq3ad.Platform.Api.Data;

/// <summary>
/// Fictional sample data for development and public demos, registered scoped. Must be safe to run again on a seeded
/// database. All seeders share one transaction, so do not open a connection of your own.
/// Customer accounts use order 10, staff accounts 15, catalogues 20 to 29, bookings 30 to 39.
/// </summary>
public interface IDevelopmentSeeder
{
    int Order { get; }

    Task SeedAsync(CancellationToken cancellationToken);
}
