using System.Net;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Http;

internal static class HttpSetup
{
    /// <summary>Every request body of the contract is a small JSON object.</summary>
    private const long MaxBodyBytes = 128 * 1024;

    public static IServiceCollection AddHttp(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddCheckedOptions<ApiOptions>(configuration, ApiOptions.Section, ApiOptions.Check);
        var api = configuration.GetSection(ApiOptions.Section).Get<ApiOptions>() ?? new ApiOptions();

        services.AddControllers(mvc =>
            {
                mvc.Conventions.Add(new SurfaceRoutes());
                mvc.ModelMetadataDetailsProviders.Add(new ValidationCodes());
                mvc.Filters.Add(new BrokenTextFilter());
                // JSON is the only format, for a bare string as well.
                mvc.OutputFormatters.RemoveType<Microsoft.AspNetCore.Mvc.Formatters.StringOutputFormatter>();
            })
            .ConfigureApplicationPartManager(parts =>
            {
                var standard = parts.FeatureProviders.OfType<ControllerFeatureProvider>().Single();
                parts.FeatureProviders.Remove(standard);
                parts.FeatureProviders.Add(new SurfaceControllers(api.Surfaces.ToHashSet()));
            })
            .ConfigureApiBehaviorOptions(behavior =>
            {
                behavior.InvalidModelStateResponseFactory = InputValidation.Respond;
                behavior.SuppressMapClientErrors = true;
            })
            .AddJsonOptions(json =>
            {
                Json.Configure(json.JsonSerializerOptions);
                json.JsonSerializerOptions.Converters.Add(new BrokenTextConverter());
            });

        services.AddRateLimits(configuration);
        services.AddSingleton<Readiness>();
        services.AddStartupWarning(provider =>
            provider.GetRequiredService<IHostEnvironment>().IsDevelopment()
            || provider.GetRequiredService<IOptions<ApiOptions>>().Value.TrustedProxies.Length > 0
                ? null
                : "Api:TrustedProxies is empty. Behind a proxy every visitor then has the proxy's address and shares one "
                    + "rate limit: ten wrong passwords a minute lock everybody out of signing in. List the proxies' addresses, "
                    + "see 'Proxies and addresses' in docs/architecture.md.");
        services.Configure<ForwardedHeadersOptions>(forwarded =>
        {
            forwarded.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
            // The header is read from the right, the end written by the proxy nearest to us, and only past proxies we
            // know: the first other address is the visitor, and whatever a visitor made up stands to its left. Without
            // a known proxy as the sender nothing is read. Said in full so that no default can loosen it.
            forwarded.ForwardLimit = null;
            forwarded.KnownProxies.Clear();
            forwarded.KnownIPNetworks.Clear();
            forwarded.KnownProxies.Add(IPAddress.IPv6Loopback);
            forwarded.KnownIPNetworks.Add(new System.Net.IPNetwork(IPAddress.Parse("127.0.0.0"), 8));
            foreach (var proxy in api.TrustedProxies)
            {
                if (System.Net.IPNetwork.TryParse(proxy, out var network))
                {
                    forwarded.KnownIPNetworks.Add(network);
                }
                else if (IPAddress.TryParse(proxy, out var address))
                {
                    forwarded.KnownProxies.Add(address);
                }
            }
        });
        services.Configure<Microsoft.AspNetCore.Server.Kestrel.Core.KestrelServerOptions>(kestrel =>
        {
            kestrel.AddServerHeader = false;
            kestrel.Limits.MaxRequestBodySize = MaxBodyBytes;
        });
        return services;
    }

    public static WebApplication UseHttp(this WebApplication app)
    {
        app.UseForwardedHeaders();
        app.UseSecurityHeaders(app.Environment);
        app.UseExceptionHandler(failed => failed.Run(WriteExceptionAsync));
        app.UseStatusCodePages(context => ProblemWriter.WriteAsync(
            context.HttpContext, CommonErrors.ForStatus(context.HttpContext.Response.StatusCode)));
        app.UseMiddleware<RequestRules>();
        app.UseRouting();
        app.UseRateLimiter();
        app.UseAuthentication();
        app.UseAuthorization();
        return app;
    }

    private static Task WriteExceptionAsync(HttpContext context) =>
        ProblemWriter.WriteAsync(context, context.Features.Get<IExceptionHandlerFeature>()?.Error switch
        {
            BadHttpRequestException bad => CommonErrors.ForStatus(bad.StatusCode),
            DbUpdateConcurrencyException => CommonErrors.VersionConflict,
            { } error when error.IsTransient() => CommonErrors.Unavailable,
            _ => CommonErrors.Internal,
        });
}
