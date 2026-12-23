using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Http;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Schedule;

[Route("me/schedule")]
public sealed class ScheduleController(ScheduleService schedule, CalendarFile calendar) : AppApiController
{
    [HttpGet]
    public async Task<ActionResult<SchedulePage>> List(
        DateOnly? from, DateOnly? to, string? scope, int? page, int? pageSize, CancellationToken cancellationToken) =>
        Respond(await schedule.ListAsync(from, to, scope, new PageRequest(page, pageSize), cancellationToken));

    [HttpGet("next")]
    public async Task<ActionResult<NextScheduleItem>> Next(CancellationToken cancellationToken) =>
        await schedule.NextAsync(cancellationToken);

    [HttpGet("pending")]
    public async Task<ActionResult<PendingScheduleItems>> Pending(CancellationToken cancellationToken) =>
        await schedule.PendingAsync(cancellationToken);

    /// <summary>
    /// A download is a plain link, which cannot send the site's language: <paramref name="lang"/>
    /// can, and <c>Accept-Language</c> decides otherwise.
    /// </summary>
    [HttpGet("/" + Surfaces.AppPath + "/me/schedule.ics")]
    public async Task<ActionResult> Download(string? lang, CancellationToken cancellationToken) =>
        Calendar(await schedule.ConfirmedAsync(cancellationToken), lang, "maq3ad-schedule.ics");

    [HttpGet("{kind}/{id:guid}.ics")]
    public async Task<ActionResult> DownloadOne(string kind, Guid id, string? lang, CancellationToken cancellationToken) =>
        await schedule.FindAsync(kind, id, cancellationToken) is { } item
            ? Calendar([item], lang, $"maq3ad-{item.Code}.ics")
            : Fail(CommonErrors.NotFound);

    private FileContentResult Calendar(IReadOnlyList<ScheduleItem> items, string? lang, string fileName) =>
        File(calendar.Write(items, Languages.IsSupported(lang) ? lang! : HttpContext.Language()), CalendarFile.ContentType, fileName);
}

/// <summary>The private subscription link of the signed-in customer.</summary>
[Route("me/calendar-feed")]
public sealed class CalendarFeedController(CalendarFeeds feeds, ICurrentUser current, IOptions<PlatformOptions> platform) : AppApiController
{
    [HttpGet]
    public async Task<ActionResult<CalendarFeedInfo>> Show(CancellationToken cancellationToken)
    {
        var createdAt = await feeds.CreatedAtAsync(current.RequiredId, cancellationToken);
        return new CalendarFeedInfo(createdAt is not null, createdAt);
    }

    /// <summary>The only time the link is shown: the server keeps nothing it could be read from.</summary>
    [HttpPost]
    public async Task<ActionResult<CalendarFeedLink>> Rotate(CancellationToken cancellationToken)
    {
        var token = await feeds.RotateAsync(current.RequiredId, cancellationToken);
        return new CalendarFeedLink($"{platform.Value.SiteUrl}/{Surfaces.AppPath}/calendar/{token}.ics");
    }

    [HttpDelete]
    public async Task<ActionResult> Revoke(CancellationToken cancellationToken)
    {
        await feeds.RevokeAsync(current.RequiredId, cancellationToken);
        return Respond(Result.Ok);
    }
}

/// <summary>What calendar programs fetch. They have no session: the link itself is the key.</summary>
[Route("calendar")]
public sealed class SubscribedCalendarController(
    CalendarFeeds feeds, ScheduleService schedule, CalendarFile calendar, PlatformDbContext db) : AppApiController
{
    [HttpGet("{token}.ics")]
    [AllowAnonymous]
    public async Task<ActionResult> Show(string token, CancellationToken cancellationToken)
    {
        if (await feeds.OwnerAsync(token, cancellationToken) is not { } owner)
        {
            return Fail(CommonErrors.NotFound);
        }

        // The program's own language says nothing about its owner's.
        var language = await db.Users.Where(user => user.Id == owner).Select(user => user.Locale).SingleAsync(cancellationToken);
        return File(calendar.Write(await schedule.SubscribedAsync(owner, cancellationToken), language), CalendarFile.ContentType);
    }
}
