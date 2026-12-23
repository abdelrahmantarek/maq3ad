using Maq3ad.Platform.Api.Tests.Harness;

namespace Maq3ad.Platform.Api.Tests.Ticketing;

public sealed class TicketingSettingsTests
{
    [Theory]
    [InlineData("Ticketing:SigningKey", "", "Ticketing:SigningKey is not set")]
    [InlineData("Ticketing:SigningKey", "too-short", "at least 32 characters")]
    [InlineData("Ticketing:HoldMinutes", "0", "Ticketing:HoldMinutes")]
    [InlineData("Ticketing:MaxSeatsPerCustomer", "0", "Ticketing:MaxSeatsPerCustomer")]
    [InlineData("Ticketing:FeeRatePercent", "80", "Ticketing:FeeRatePercent")]
    public async Task A_deployment_with_a_bad_setting_does_not_start(string key, string value, string complaint)
    {
        var failure = await Assert.ThrowsAnyAsync<Exception>(async () =>
        {
            await using var live = await TestApp.StartAsync(settings =>
            {
                settings.Environment = "Production";
                settings.Values[key] = value;
            });
            await live.Visitor().GetAsync("/api/health");
        });

        Assert.Contains(complaint, failure.ToString());
    }
}
