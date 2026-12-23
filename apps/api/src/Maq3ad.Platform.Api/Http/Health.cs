using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;

namespace Maq3ad.Platform.Api.Http;

internal static class Health
{
    public static void MapHealth(this WebApplication app)
    {
        app.MapGet("/api/health", () => Results.Ok(new { status = "ok" }))
            .AllowAnonymous().DisableRateLimiting();
        app.MapGet("/api/health/ready", async (HttpContext context, DatabaseInitializer database, ILoggerFactory loggers) =>
        {
            try
            {
                using var patience = CancellationTokenSource.CreateLinkedTokenSource(context.RequestAborted);
                patience.CancelAfter(TimeSpan.FromSeconds(3));
                var problem = await database.FindProblemAsync(patience.Token);
                if (problem is null)
                {
                    await context.Response.WriteAsJsonAsync(new { status = "ready" }, context.RequestAborted);
                    return;
                }

                loggers.CreateLogger("Health").LogWarning("Not ready: {Problem}", problem);
            }
            catch (Exception exception) when (!context.RequestAborted.IsCancellationRequested)
            {
                loggers.CreateLogger("Health").LogWarning(exception, "The database does not answer");
            }

            await ProblemWriter.WriteAsync(context, CommonErrors.Unavailable);
        }).AllowAnonymous().DisableRateLimiting();
    }
}
