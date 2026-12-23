using Maq3ad.Platform.Api.Audit;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Demo;
using Maq3ad.Platform.Api.Dev;
using Maq3ad.Platform.Api.Http;
using Maq3ad.Platform.Api.Mail;
using Maq3ad.Platform.Api.Matches;
using Maq3ad.Platform.Api.Panel;
using Maq3ad.Platform.Api.Payments;
using Maq3ad.Platform.Api.Pitches;
using Maq3ad.Platform.Api.Schedule;
using Maq3ad.Platform.Api.Site;
using Maq3ad.Platform.Api.Ticketing;

var builder = WebApplication.CreateBuilder(args);
builder.AddLocalSettings();

var services = builder.Services;
var configuration = builder.Configuration;

services.AddCheckedOptions<PlatformOptions>(configuration, PlatformOptions.Section, PlatformOptions.Check);
services.AddClock(builder.Environment);
services.AddHttp(configuration);
services.AddData(configuration);
services.AddDemo(configuration);
services.AddMail(builder.Environment);
services.AddSiteCache(configuration);
services.AddWorkers(configuration);
services.AddOpenApiDocuments(builder.Environment);

services.AddAuth(configuration);
services.AddAudit(configuration);
services.AddPayments(configuration);
services.AddSchedule(configuration);
services.AddMatches(configuration);
services.AddTicketing(configuration);
services.AddPitches(configuration);
services.AddPanel(configuration);

var app = builder.Build();

if (await ConsoleCommands.TryRunAsync(app, args) is { } exitCode)
{
    return exitCode;
}

app.UseHttp();
app.MapControllers();
app.MapHealth();
app.MapOpenApiDocuments();

await app.RunAsync();
return 0;

/// <summary>Exposed so the test project can host the application.</summary>
public partial class Program;
