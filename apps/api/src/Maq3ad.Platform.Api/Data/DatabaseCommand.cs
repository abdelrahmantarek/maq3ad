using Maq3ad.Platform.Api.Common;

namespace Maq3ad.Platform.Api.Data;

/// <summary><c>db migrate</c>, <c>db reset</c> and <c>db seed</c>.</summary>
internal sealed class DatabaseCommand(DatabaseInitializer initializer) : IConsoleCommand
{
    public string Name => "db";

    public string Usage =>
        """
        db migrate   apply the missing migrations
        db reset     drop everything, create it again and seed it (development only)
        db seed      apply the missing migrations and add the sample data (development only)
        """;

    public async Task<int> RunAsync(IReadOnlyList<string> arguments, CancellationToken cancellationToken)
    {
        switch (arguments)
        {
            case ["migrate"]:
                await initializer.MigrateAsync(cancellationToken);
                return 0;
            case ["reset"]:
                await initializer.ResetAsync(cancellationToken);
                await initializer.SeedAsync(cancellationToken);
                return 0;
            case ["seed"]:
                await initializer.MigrateAsync(cancellationToken);
                await initializer.SeedAsync(cancellationToken);
                return 0;
            default:
                return 2;
        }
    }
}
