using Maq3ad.Platform.Api.Errors;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Authorization.Policy;

namespace Maq3ad.Platform.Api.Auth;

/// <summary>Names for <c>[Authorize(Policy = …)]</c>. The surface base classes already apply the first two.</summary>
public static class Policies
{
    /// <summary>A guest or a member.</summary>
    public const string Customer = "customer";

    /// <summary>Any staff member with the second factor done.</summary>
    public const string Staff = "staff";

    /// <summary>An admin with the second factor done.</summary>
    public const string Admin = "admin";

    internal static void Configure(AuthorizationOptions options)
    {
        var customer = new AuthorizationPolicyBuilder(SessionAuthentication.SchemeName)
            .RequireClaim(SessionClaims.Kind, UserKinds.Guest, UserKinds.Member)
            .Build();
        options.AddPolicy(Customer, customer);
        options.AddPolicy(Staff, policy => policy
            .AddAuthenticationSchemes(SessionAuthentication.SchemeName)
            .RequireClaim(SessionClaims.Kind, UserKinds.Staff)
            .RequireAssertion(context => !context.User.HasClaim(SessionClaims.Pending, "true")));
        options.AddPolicy(Admin, policy => policy
            .AddAuthenticationSchemes(SessionAuthentication.SchemeName)
            .RequireClaim(SessionClaims.Kind, UserKinds.Staff)
            .RequireClaim(SessionClaims.StaffRole, StaffRoles.Admin)
            .RequireAssertion(context => !context.User.HasClaim(SessionClaims.Pending, "true")));
        // An endpoint that names no policy is not public by accident: it is closed to everyone.
        options.FallbackPolicy = new AuthorizationPolicyBuilder().RequireAssertion(_ => false).Build();
        options.DefaultPolicy = options.FallbackPolicy;
    }
}

/// <summary>Answers refused requests with the contract's problems instead of empty responses.</summary>
internal sealed class AuthorizationProblems : IAuthorizationMiddlewareResultHandler
{
    public Task HandleAsync(
        RequestDelegate next, HttpContext context, AuthorizationPolicy policy, PolicyAuthorizationResult authorizeResult)
    {
        if (authorizeResult.Succeeded)
        {
            return next(context);
        }

        switch (context.GetEndpoint())
        {
            // The closed fallback policy also covers addresses that do not exist …
            case null:
                return ProblemWriter.WriteAsync(context, CommonErrors.NotFound);
            // … and the router's own answers (405, 415), which are not mapped endpoints.
            case not RouteEndpoint:
                return next(context);
        }

        var error = context.User.HasClaim(SessionClaims.Pending, "true") ? AuthErrors.TwoFactorRequired
            : authorizeResult.Forbidden && context.User.Identity?.IsAuthenticated == true ? CommonErrors.Forbidden
            : CommonErrors.Unauthenticated;
        return ProblemWriter.WriteAsync(context, error);
    }
}
