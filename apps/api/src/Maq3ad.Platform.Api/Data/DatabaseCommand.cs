using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Site;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Data;

/// <summary><c>db migrate</c>, <c>db reset</c> and <c>db seed</c>.</summary>
internal sealed class DatabaseCommand(
    DatabaseInitializer initializer, PlatformDbContext db, ISiteCache site, SiteCacheSender sender) : IConsoleCommand
{
    public string Name => "db";

    public string Usage =>
        """
        db migrate   apply the missing migrations
        db reset     drop everything, create it again and seed it (development only)
        db seed      apply the missing migrations and add the sample data (development, or an empty database in demo mode)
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
                await SeedAsync(cancellationToken);
                return 0;
            case ["seed"]:
                await SeedAsync(cancellationToken);
                return 0;
            default:
                return 2;
        }
    }

    private async Task SeedAsync(CancellationToken cancellationToken)
    {
        await initializer.SeedAsync(cancellationToken);

        // A site that is already running has kept its empty pages. The workers that usually tell it do not run here.
        var matches = await db.Matches.Select(match => match.Slug).ToListAsync(cancellationToken);
        site.Invalidate([SiteCacheTags.Matches, SiteCacheTags.Pitches, .. matches.Select(SiteCacheTags.Match)]);
        await sender.SendWaitingAsync(cancellationToken);
    }
}
