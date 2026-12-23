using System.Security.Cryptography;
using System.Text;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Http;
using Maq3ad.Platform.Api.Payments;
using Maq3ad.Platform.Api.Schedule;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Ticketing;

internal static class TicketingSetup
{
    public static IServiceCollection AddTicketing(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddCheckedOptions<TicketingOptions>(configuration, TicketingOptions.Section, TicketingOptions.Check);
        services.AddSingleton<SeatMaps>();
        services.AddSingleton(CreateTokens);

        services.AddScoped<SeatMapService>();
        services.AddScoped<SeatLedger>();
        services.AddScoped<HoldsService>();
        services.AddScoped<OrderLifecycle>();
        services.AddScoped<OrderDescriptions>();
        services.AddScoped<TicketOrdersService>();
        services.AddScoped<OrdersPanelService>();
        services.AddScoped<GateService>();

        services.AddScoped<IPaymentSubject, TicketPayments>();
        services.AddScoped<IExpiring, TicketExpiry>();
        services.AddScoped<IScheduleSource, TicketSchedule>();
        services.AddScoped<IAccountDataSource, TicketAccountData>();
        services.AddScoped<ICustomerFileSource, TicketCustomerFile>();
        services.AddScoped<IDevelopmentSeeder, TicketingSeeder>();
        return services;
    }

    private static TicketTokens CreateTokens(IServiceProvider services)
    {
        var secret = services.GetRequiredService<IOptions<TicketingOptions>>().Value.SigningKey;
        if (string.IsNullOrWhiteSpace(secret))
        {
            // Only possible in development: elsewhere the application does not start without the key.
            services.GetRequiredService<ILogger<TicketTokens>>().LogWarning(
                "Ticketing:SigningKey is not set; the QR codes of tickets are valid until the next start");
            return new TicketTokens(RandomNumberGenerator.GetBytes(TicketTokens.MinimumKeyBytes));
        }

        return new TicketTokens(HKDF.DeriveKey(
            HashAlgorithmName.SHA256, Encoding.UTF8.GetBytes(secret), TicketTokens.MinimumKeyBytes, info: "maq3ad tickets"u8.ToArray()));
    }
}
