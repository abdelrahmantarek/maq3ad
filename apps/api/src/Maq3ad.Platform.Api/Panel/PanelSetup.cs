using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Http;
using Microsoft.AspNetCore.Mvc;

namespace Maq3ad.Platform.Api.Panel;

internal static class PanelSetup
{
    public static IServiceCollection AddPanel(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddCheckedOptions<PanelOptions>(configuration, PanelOptions.Section, PanelOptions.Check);
        services.AddCheckedOptions<RetentionOptions>(configuration, RetentionOptions.Section, RetentionOptions.Check);

        services.AddSingleton<SecretBox>();
        services.AddScoped<TemporaryPasswords>();
        services.Configure<MvcOptions>(mvc => mvc.Conventions.Add(new PasswordChangeGate.Everywhere()));
        services.AddScoped<StaffSignInService>();
        services.AddScoped<StaffService>();
        services.AddScoped<BookedContacts>();
        services.AddScoped<CustomersService>();
        services.AddScoped<AuditReader>();
        services.AddScoped<IDevelopmentSeeder, PanelSeeder>();

        services.AddSingleton<RetentionJob>();
        services.AddSingleton<RetentionWorker>();
        services.AddHostedService(provider => provider.GetRequiredService<RetentionWorker>());

        services.AddScoped<IConsoleCommand, RetentionCommand>();
        services.AddScoped<IConsoleCommand, AccessCommand>();
        services.AddScoped<IConsoleCommand, StaffCommand>();
        return services;
    }
}
