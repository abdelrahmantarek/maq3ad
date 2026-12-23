using System.ComponentModel.DataAnnotations;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Http;
using Maq3ad.Platform.Api.Mail;
using Microsoft.AspNetCore.Mvc;

namespace Maq3ad.Platform.Api.Dev;

/// <summary>Reads the e-mails that were "sent" and moves the clock. Not registered outside development (AC-9).</summary>
[Route("")]
public sealed class DevController(DevMailbox mailbox, ShiftableTimeProvider clock) : DevApiController
{
    private const int MaxAdvanceSeconds = 366 * 24 * 60 * 60;

    /// <summary>The last messages, newest first, optionally only those to one address.</summary>
    [HttpGet("mailbox")]
    public ActionResult<DevMails> Mailbox(string? to) => new DevMails(mailbox.Read(to));

    [HttpPost("clock/advance")]
    public ActionResult<DevClock> Advance(AdvanceClockRequest request)
    {
        clock.Advance(TimeSpan.FromSeconds(request.Seconds));
        return Clock();
    }

    [HttpDelete("clock")]
    public ActionResult<DevClock> Reset()
    {
        clock.Reset();
        return Clock();
    }

    private DevClock Clock() => new(clock.Now(), (long)clock.Offset.TotalSeconds);

    public sealed record AdvanceClockRequest([Range(1, MaxAdvanceSeconds)] int Seconds);
}

public sealed record DevMails(IReadOnlyList<StoredMail> Items);

public sealed record DevClock(DateTimeOffset ServerTime, long OffsetSeconds);
