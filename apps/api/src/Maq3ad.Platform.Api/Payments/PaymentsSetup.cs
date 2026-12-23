namespace Maq3ad.Platform.Api.Payments;

internal static class PaymentsSetup
{
    public static IServiceCollection AddPayments(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddScoped<PaymentsService>();
        services.AddScoped<DemoPaymentProvider>();
        return services;
    }
}
