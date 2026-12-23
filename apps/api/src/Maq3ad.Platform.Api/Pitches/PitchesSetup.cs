using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Http;
using Maq3ad.Platform.Api.Payments;
using Maq3ad.Platform.Api.Schedule;

namespace Maq3ad.Platform.Api.Pitches;

internal static class PitchesSetup
{
    public static IServiceCollection AddPitches(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddCheckedOptions<PitchesOptions>(configuration, PitchesOptions.Section, PitchesOptions.Check);

        services.AddScoped<PitchTimetable>();
        services.AddScoped<PitchSettlement>();
        services.AddScoped<PitchesCatalogueService>();
        services.AddScoped<PitchBookingsService>();
        services.AddScoped<PitchesPanelBookings>();
        services.AddScoped<PitchesPanelCalendar>();
        services.AddScoped<PitchesPanelCatalogue>();

        services.AddScoped<IPaymentSubject, PitchPayments>();
        services.AddScoped<IScheduleSource, PitchesSchedule>();
        services.AddScoped<IExpiring, PitchesExpiry>();
        services.AddScoped<IAccountDataSource, PitchesAccountData>();
        services.AddScoped<ICustomerFileSource, PitchesCustomerFile>();
        services.AddSingleton<ISchemaExtras, PitchesSchema>();
        services.AddScoped<IDevelopmentSeeder, PitchesCatalogueSeeder>();
        services.AddScoped<IDevelopmentSeeder, PitchBookingsSeeder>();
        return services;
    }
}
