import type { PitchBooking } from "../api/types";

export type CalendarText = { title: string; place: string; note: string };

/** Lines longer than 75 octets are folded, and never inside a character (RFC 5545, 3.1). */
function fold(line: string): string {
  const encoder = new TextEncoder();
  let out = "";
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > 74) {
      out += "\r\n ";
      size = 1;
    }
    out += char;
    size += bytes;
  }
  return out;
}

const escape = (text: string) => text.replace(/([\\;,])/g, "\\$1").replace(/\r?\n/g, "\\n");
const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, "");

/** One booking as an iCalendar file, the way the server's own download looks. */
export function bookingToIcs(booking: PitchBooking, text: CalendarText): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//maq3ad//pitch bookings//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:pitch-${booking.id}@maq3ad.test`,
    `SEQUENCE:${booking.version}`,
    `DTSTAMP:${stamp(booking.serverTime)}`,
    `DTSTART:${stamp(booking.startsAt)}`,
    `DTEND:${stamp(booking.endsAt)}`,
    `SUMMARY:${escape(text.title)}`,
    `LOCATION:${escape(text.place)}`,
    `DESCRIPTION:${escape(text.note)}`,
    "STATUS:CONFIRMED",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return `${lines.map(fold).join("\r\n")}\r\n`;
}
