using System.Net;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.EntityFrameworkCore;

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
        services.Configure<ForwardedHeadersOptions>(forwarded =>
        {
            forwarded.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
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
