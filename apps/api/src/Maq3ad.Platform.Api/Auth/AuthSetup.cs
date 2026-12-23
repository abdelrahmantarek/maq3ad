using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Http;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;

namespace Maq3ad.Platform.Api.Auth;

internal static class AuthSetup
{
    public static IServiceCollection AddAuth(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddCheckedOptions<SessionOptions>(configuration, SessionOptions.Section, SessionOptions.Check);
        services.AddCheckedOptions<LegalOptions>(configuration, LegalOptions.Section, LegalOptions.Check);

        services.AddIdentityCore<AppUser>(identity =>
            {
                identity.Password.RequiredLength = 8;
                identity.Password.RequireDigit = true;
                identity.Password.RequireLowercase = false;
                identity.Password.RequireUppercase = false;
                identity.Password.RequireNonAlphanumeric = false;
                identity.User.RequireUniqueEmail = false;
            })
            .AddEntityFrameworkStores<PlatformDbContext>();

        services.AddHttpContextAccessor();
        services.AddAuthentication(SessionAuthentication.SchemeName)
            .AddScheme<AuthenticationSchemeOptions, SessionAuthentication>(SessionAuthentication.SchemeName, null);
        services.AddAuthorization(Policies.Configure);
        services.AddSingleton<IAuthorizationMiddlewareResultHandler, AuthorizationProblems>();

        services.AddScoped<ICurrentUser, CurrentUser>();
        services.AddScoped<SessionStore>();
        services.AddScoped<ISignIn, SignIn>();
        services.AddSingleton<LegalTerms>();
        services.AddScoped<IConsentLog, ConsentLog>();
        services.AddSingleton<ISchemaExtras, ConsentLogProtection>();

        services.AddScoped<PasswordCheck>();
        services.AddScoped<AccountLinks>();
        services.AddScoped<AccountsService>();
        services.AddScoped<ProfileService>();
        services.AddScoped<Housekeeping>();
        services.AddHostedService<HousekeepingWorker>();
        services.AddScoped<AccountLifecycle>();
        services.AddScoped<IAccountDataSource, AccountRecords>();
        services.AddScoped<IAccountDataSource, PaymentRecords>();
        services.AddScoped<IDevelopmentSeeder, AccountSeeder>();
        return services;
    }
}
