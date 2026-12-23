/**
 * Calendar dates and wall-clock times in the time zone of the pitch. A local date and time
 * are always converted together, so days with a daylight-saving change stay correct.
 */

const pad = (n: number) => String(n).padStart(2, "0");

export function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return addDays(value, 0) === value;
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** 0 = Sunday. */
export function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function wallClock(instant: number, timeZone: string): { date: string; time: string; asUtc: number } {
  let format = formatters.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
    formatters.set(timeZone, format);
  }
  const part: Record<string, number> = {};
  for (const { type, value } of format.formatToParts(instant)) part[type] = Number(value);
  const { year = 0, month = 1, day = 1, hour = 0, minute = 0 } = part;
  return {
    date: `${year}-${pad(month)}-${pad(day)}`,
    time: `${pad(hour)}:${pad(minute)}`,
    asUtc: Date.UTC(year, month - 1, day, hour, minute),
  };
}

/** The local date and time of an instant, e.g. { date: "2027-01-22", time: "18:00" }. */
export function localParts(iso: string, timeZone: string): { date: string; time: string } {
  const { date, time } = wallClock(Date.parse(iso), timeZone);
  return { date, time };
}

/**
 * The instant at which a local clock shows `time` on `date`. "24:00" is the start of the next
 * day. A time skipped by a clock change resolves to the first moment after the gap; a repeated
 * one to its first occurrence.
 */
export function instantOf(date: string, time: string, timeZone: string): number {
  const [hour, minute] = time.split(":").map(Number) as [number, number];
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const wanted = Date.UTC(y, m - 1, d, hour, minute);
  const offsetAt = (instant: number) => wallClock(instant, timeZone).asUtc - instant;
  const day = 24 * 3_600_000;
  const before = offsetAt(wanted - day);
  const after = offsetAt(wanted + day);
  const candidates = [wanted - Math.max(before, after), wanted - Math.min(before, after)];
  for (const instant of candidates) if (wallClock(instant, timeZone).asUtc === wanted) return instant;
  return changeBefore(wanted - before, after, timeZone);
}

/** The minute, up to three hours before `instant`, from which the zone's offset is `offset`. */
function changeBefore(instant: number, offset: number, timeZone: string): number {
  let low = instant - 3 * 3_600_000;
  let high = instant;
  while (high - low > 60_000) {
    const middle = Math.floor((low + high) / 2 / 60_000) * 60_000;
    if (wallClock(middle, timeZone).asUtc - middle === offset) high = middle;
    else low = middle;
  }
  return high;
}

export function isoOf(instant: number): string {
  return new Date(instant).toISOString().replace(".000Z", "Z");
}
