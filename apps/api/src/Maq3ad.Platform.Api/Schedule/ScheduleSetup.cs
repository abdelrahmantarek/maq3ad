using Maq3ad.Platform.Api.Auth;

namespace Maq3ad.Platform.Api.Schedule;

internal static class ScheduleSetup
{
    public static IServiceCollection AddSchedule(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddScoped<CalendarFeeds>();
        services.AddScoped<ScheduleService>();
        services.AddSingleton<CalendarFile>();
        services.AddScoped<IAccountDataSource, CalendarFeedRecords>();
        return services;
    }
}
