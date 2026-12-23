import type { ScheduleItem } from "../api/types";

/** Everything a calendar entry says about a booking, in one language. */
export type CalendarEntry = {
  uid: string;
  title: string;
  location: string;
  description: string;
  startsAt: string;
  endsAt: string;
};

const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, "");

function escapeText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** RFC 5545: lines longer than 75 octets continue on the next line after a space. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  const lines: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > 75) {
      lines.push(current);
      current = " ";
      size = 1;
    }
    current += char;
    size += bytes;
  }
  lines.push(current);
  return lines.join("\r\n");
}

export function icsFile(entries: readonly CalendarEntry[], nowIso: string): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Maq3ad//Schedule//EN", "CALSCALE:GREGORIAN"];
  for (const entry of entries) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${entry.uid}`,
      `DTSTAMP:${stamp(nowIso)}`,
      `DTSTART:${stamp(entry.startsAt)}`,
      `DTEND:${stamp(entry.endsAt)}`,
      `SUMMARY:${escapeText(entry.title)}`,
      `LOCATION:${escapeText(entry.location)}`,
      `DESCRIPTION:${escapeText(entry.description)}`,
      "STATUS:CONFIRMED",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return `${lines.map(fold).join("\r\n")}\r\n`;
}

/** Stable across downloads, so importing the same booking twice updates it. */
export function uidOf(item: Pick<ScheduleItem, "kind" | "id">): string {
  return `${item.kind}-${item.id}@maq3ad.example`;
}

/**
 * Opens Google Calendar with the entry filled in; nothing is sent until the visitor
 * follows the link, and it carries the booking only, never the person.
 */
export function googleCalendarUrl(entry: Omit<CalendarEntry, "uid">): string {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: entry.title,
    dates: `${stamp(entry.startsAt)}/${stamp(entry.endsAt)}`,
    location: entry.location,
    details: entry.description,
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

/** The same feed address with the scheme calendar apps register for subscriptions. */
export function webcalUrl(url: string): string {
  return url.replace(/^https?:/, "webcal:");
}
