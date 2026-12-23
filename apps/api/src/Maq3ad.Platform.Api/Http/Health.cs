using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;

namespace Maq3ad.Platform.Api.Http;

internal static class Health
{
    public static void MapHealth(this WebApplication app)
    {
        app.MapGet("/api/health", () => Results.Ok(new { status = "ok" }))
            .AllowAnonymous().DisableRateLimiting();
        app.MapGet("/api/health/ready", async (HttpContext context, Readiness readiness) =>
        {
            if (await readiness.IsReadyAsync(context.RequestAborted))
            {
                await context.Response.WriteAsJsonAsync(new { status = "ready" }, context.RequestAborted);
                return;
            }

            await ProblemWriter.WriteAsync(context, CommonErrors.Unavailable);
        }).AllowAnonymous().DisableRateLimiting();
    }
}

/// <summary>
/// Whether the database answers and fits this version. Anybody may ask as often as they like, so the database is
/// asked once every few seconds at most, by one request at a time, and everyone else gets that answer.
/// </summary>
internal sealed class Readiness(IServiceScopeFactory scopes, TimeProvider time, ILogger<Readiness> logger) : IDisposable
{
    public static readonly TimeSpan Fresh = TimeSpan.FromSeconds(5);

    private static readonly TimeSpan Patience = TimeSpan.FromSeconds(3);

    private readonly SemaphoreSlim gate = new(1, 1);
    private (bool Ready, DateTimeOffset At)? last;

    public async Task<bool> IsReadyAsync(CancellationToken cancellationToken)
    {
        await gate.WaitAsync(cancellationToken);
        try
        {
            // The clock can be put back in development, so an answer from the future is not fresh either.
            var now = time.Now();
            if (last is not { } known || now < known.At || now - known.At >= Fresh)
            {
                known = (await AskAsync(), time.Now());
                last = known;
            }

            return known.Ready;
        }
        finally
        {
            gate.Release();
        }
    }

    public void Dispose() => gate.Dispose();

    /// <summary>Not tied to the request that happens to ask: the answer is for all of them.</summary>
    private async Task<bool> AskAsync()
    {
        try
        {
            await using var scope = scopes.CreateAsyncScope();
            // Built once, by whoever comes first. On a busy machine that alone takes seconds, which are not the database's.
            _ = scope.ServiceProvider.GetRequiredService<PlatformDbContext>().Model;
            using var patience = new CancellationTokenSource(Patience);
            var problem = await scope.ServiceProvider.GetRequiredService<DatabaseInitializer>().FindProblemAsync(patience.Token);
            if (problem is not null)
            {
                logger.LogWarning("Not ready: {Problem}", problem);
            }

            return problem is null;
        }
        catch (Exception exception)
        {
            logger.LogWarning(exception, "Not ready: the database does not answer");
            return false;
        }
    }
}
