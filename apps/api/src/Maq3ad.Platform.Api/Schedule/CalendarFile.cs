using System.Globalization;
using System.Text;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Http;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Schedule;

/// <summary>
/// Writes bookings as an iCalendar file (RFC 5545). Times are in UTC, so no time-zone definition is
/// needed and every calendar shows them in its owner's zone. The <c>UID</c> of a booking never
/// changes: importing it again updates the entry instead of adding a second one.
/// </summary>
public sealed class CalendarFile(TimeProvider time, IOptions<PlatformOptions> platform)
{
    public const string ContentType = "text/calendar; charset=utf-8";

    /// <summary>A line may be 75 octets long, without the line break.</summary>
    private const int MaxLineOctets = 75;

    public byte[] Write(IEnumerable<ScheduleItem> items, string language)
    {
        var file = new StringBuilder();
        Line(file, "BEGIN:VCALENDAR");
        Line(file, "VERSION:2.0");
        Line(file, "PRODID:-//Maq3ad//Bookings//EN");
        Line(file, "CALSCALE:GREGORIAN");
        Line(file, "METHOD:PUBLISH");
        Line(file, $"X-WR-CALNAME:{Text(language == Languages.English ? "Maq3ad (demo)" : "مقعد (تجريبي)")}");
        // How often a subscribed calendar should look again.
        Line(file, "REFRESH-INTERVAL;VALUE=DURATION:PT1H");
        Line(file, "X-PUBLISHED-TTL:PT1H");
        var stamp = Instant(time.Now());
        foreach (var item in items)
        {
            Line(file, "BEGIN:VEVENT");
            Line(file, $"UID:{item.Kind}-{item.Id:D}@maq3ad");
            Line(file, $"DTSTAMP:{stamp}");
            Line(file, $"DTSTART:{Instant(item.StartsAt)}");
            Line(file, $"DTEND:{Instant(item.EndsAt)}");
            Line(file, $"SUMMARY:{Text(item.Title.In(language))}");
            Line(file, $"LOCATION:{Text(Join(language, item.Place.Name, item.Place.City))}");
            Line(file, $"DESCRIPTION:{Text(Describe(item, language))}");
            Line(file, $"URL:{platform.Value.SiteUrl}/{language}{item.Path}");
            Line(file, $"STATUS:{Status(item.Status)}");
            Line(file, "END:VEVENT");
        }

        Line(file, "END:VCALENDAR");
        return Encoding.UTF8.GetBytes(file.ToString());
    }

    private static string Describe(ScheduleItem item, string language) => language == Languages.English
        ? $"{item.Subtitle.En}\nReference: {item.Code}\nDemo booking: this site is a demonstration, nothing real was booked or paid."
        : $"{item.Subtitle.Ar}\nرقم الحجز: {item.Code}\nحجز تجريبي: الموقع للعرض فقط، ولا يوجد حجز أو دفع حقيقي.";

    private static string Join(string language, Localized name, Localized city) =>
        $"{name.In(language)}{(language == Languages.English ? ", " : "، ")}{city.In(language)}";

    private static string Status(string status) => status switch
    {
        ScheduleStatuses.Held or ScheduleStatuses.PendingPayment => "TENTATIVE",
        ScheduleStatuses.Cancelled or ScheduleStatuses.Expired => "CANCELLED",
        _ => "CONFIRMED",
    };

    private static string Instant(DateTimeOffset instant) =>
        instant.UtcDateTime.ToString("yyyyMMdd'T'HHmmss'Z'", CultureInfo.InvariantCulture);

    /// <summary>Escapes a text value. Control characters would let a name start a line of its own.</summary>
    private static string Text(string value)
    {
        var escaped = new StringBuilder(value.Length + 8);
        foreach (var character in value.ReplaceLineEndings("\n"))
        {
            _ = character switch
            {
                '\\' or ';' or ',' => escaped.Append('\\').Append(character),
                '\n' => escaped.Append("\\n"),
                _ when char.IsControl(character) => escaped,
                _ => escaped.Append(character),
            };
        }

        return escaped.ToString();
    }

    /// <summary>Writes one line, folded where it is too long but never inside a character.</summary>
    private static void Line(StringBuilder file, string line)
    {
        var octets = 0;
        foreach (var rune in line.EnumerateRunes())
        {
            if (octets + rune.Utf8SequenceLength > MaxLineOctets)
            {
                file.Append("\r\n ");
                octets = 1;
            }

            file.Append(rune.ToString());
            octets += rune.Utf8SequenceLength;
        }

        file.Append("\r\n");
    }
}
