/**
 * Calendar arithmetic on plain dates ("YYYY-MM-DD") and months ("YYYY-MM"). Nothing here
 * reads the device's clock or time zone: a date is a square on the wall calendar of the
 * place, and only `zonedInstant` and `localParts` cross over to instants.
 */

/** Every fictional place of the site is in this zone; items still carry their own. */
export const PLACE_TIME_ZONE = "Asia/Riyadh";

/** Sunday, as `Date.getUTCDay()` counts: the first day of the week where the places are. */
const FIRST_WEEKDAY = 0;
const DAY_MS = 86_400_000;

const toUtc = (date: string) => Date.parse(`${date}T00:00:00Z`);
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function isDate(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = toUtc(value);
  return !Number.isNaN(ms) && fromUtc(ms) === value && value >= "2000-01-01" && value <= "2099-12-31";
}

export function addDays(date: string, days: number): string {
  return fromUtc(toUtc(date) + days * DAY_MS);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekdayOf(date: string): number {
  return new Date(toUtc(date)).getUTCDay();
}

export function monthOf(date: string): string {
  return date.slice(0, 7);
}

/** The same day in another month, or that month's last day when it is shorter. */
export function addMonths(date: string, months: number): string {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  const first = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(day, lastDay));
  return fromUtc(first.getTime());
}

export function weekStart(date: string): string {
  return addDays(date, -((weekdayOf(date) - FIRST_WEEKDAY + 7) % 7));
}

export function weekDates(date: string): string[] {
  const start = weekStart(date);
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

export type MonthCell = { date: string; inMonth: boolean };

/** Whole weeks, Sunday first, that cover a month (four to six of them). */
export function monthGrid(date: string): MonthCell[][] {
  const month = monthOf(date);
  const weeks: MonthCell[][] = [];
  let start = weekStart(`${month}-01`);
  do {
    weeks.push(weekDates(start).map((day) => ({ date: day, inMonth: monthOf(day) === month })));
    start = addDays(start, 7);
  } while (monthOf(start) === month);
  return weeks;
}

const partsFormat = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let format = partsFormat.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    partsFormat.set(timeZone, format);
  }
  return format;
}

/** What the wall clock and calendar of a place show at an instant. */
export function localParts(instant: number | string, timeZone: string): { date: string; time: string } {
  const ms = typeof instant === "number" ? instant : Date.parse(instant);
  const parts: Record<string, string> = {};
  for (const part of formatterFor(timeZone).formatToParts(ms)) parts[part.type] = part.value;
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
}

function offsetAt(ms: number, timeZone: string): number {
  const parts: Record<string, string> = {};
  for (const part of formatterFor(timeZone).formatToParts(ms)) parts[part.type] = part.value;
  const wall = Date.parse(
    `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}Z`,
  );
  return wall - Math.floor(ms / 1000) * 1000;
}

/** The instant a local date and time ("HH:mm") mean in a place, daylight saving included. */
export function zonedInstant(date: string, time: string, timeZone: string): number {
  const wall = Date.parse(`${date}T${time}:00Z`);
  const guess = wall - offsetAt(wall, timeZone);
  // Near a clock change the offset at the guess can differ from the one first assumed.
  return wall - offsetAt(guess, timeZone);
}
