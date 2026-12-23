namespace Maq3ad.Platform.Api.Data;

/// <summary>
/// SQL the EF model cannot express (exclusion constraints, triggers, partial expressions). The
/// statements run after the tables exist, every time the database is initialised, so each one must
/// be idempotent. Table names are quoted and qualified: <c>platform."PitchBookings"</c>.
/// </summary>
public interface ISchemaExtras
{
    IEnumerable<string> Statements { get; }
}

/// <summary>
/// Fictional development data, registered scoped. Must be safe to run again on a seeded database.
/// Customer accounts use order 10, staff accounts 15, catalogues 20 to 29, bookings 30 to 39.
/// </summary>
public interface IDevelopmentSeeder
{
    int Order { get; }

    Task SeedAsync(CancellationToken cancellationToken);
}
