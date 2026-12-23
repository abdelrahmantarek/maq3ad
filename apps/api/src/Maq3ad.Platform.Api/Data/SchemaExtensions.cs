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
/// Fictional development data. Must be safe to run again on a seeded database. Core accounts use
/// order 10; catalogues 20 to 29; bookings 30 to 39; the panel 40 to 49.
/// </summary>
public interface IDevelopmentSeeder
{
    int Order { get; }

    Task SeedAsync(CancellationToken cancellationToken);
}
