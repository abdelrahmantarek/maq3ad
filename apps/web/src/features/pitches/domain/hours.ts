import type { OpeningHours, PeakRule, Weekday } from "../api/types";

/** Weekdays in the order the site shows them: Saturday first. */
export const weekOrder: Weekday[] = [6, 0, 1, 2, 3, 4, 5];

export type HoursGroup = { weekdays: Weekday[]; opens: string | null; closes: string | null };

/** Joins neighbouring days with the same hours; a day without hours is closed (null). */
export function groupOpeningHours(hours: OpeningHours[]): HoursGroup[] {
  const groups: HoursGroup[] = [];
  for (const weekday of weekOrder) {
    const day = hours.find((entry) => entry.weekday === weekday);
    const opens = day?.opens ?? null;
    const closes = day?.closes ?? null;
    const last = groups.at(-1);
    if (last && last.opens === opens && last.closes === closes) last.weekdays.push(weekday);
    else groups.push({ weekdays: [weekday], opens, closes });
  }
  return groups;
}

export type PeakPeriod = { everyDay: boolean; weekdays: Weekday[]; allDay: boolean; from: string; to: string };

/** Saturday first, unless that would split a run: Friday and Saturday stay in this order. */
function inSequence(weekdays: number[]): Weekday[] {
  const days = weekOrder.filter((day) => weekdays.includes(day));
  const start = days.findIndex((day) => !weekdays.includes((day + 6) % 7));
  return start > 0 ? [...days.slice(start), ...days.slice(0, start)] : days;
}

/** Peak rules in display order, with "every day" and "all day" recognised. */
export function describePeak(rules: PeakRule[]): PeakPeriod[] {
  return rules.map((rule) => ({
    everyDay: weekOrder.every((day) => rule.weekdays.includes(day)),
    weekdays: inSequence(rule.weekdays),
    allDay: rule.from === "00:00" && (rule.to === "24:00" || rule.to === "00:00"),
    from: rule.from,
    to: rule.to,
  }));
}

/** A Sunday far from any clock change, used to format weekday names and wall-clock times. */
const referenceSunday = Date.UTC(2027, 0, 3);

export function weekdayName(weekday: number, tag: string, style: "long" | "short" = "long"): string {
  return new Intl.DateTimeFormat(tag, { weekday: style, timeZone: "UTC" }).format(
    referenceSunday + weekday * 86_400_000,
  );
}

export function monthName(date: string, tag: string): string {
  return new Intl.DateTimeFormat(tag, { month: "short", timeZone: "UTC" }).format(Date.parse(`${date}T00:00:00Z`));
}

/** Formats "17:00" (or "24:00") the way `formatInstant` writes the time of an hour. */
export function clockLabel(time: string, tag: string): string {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  return new Intl.DateTimeFormat(tag, {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(referenceSunday + (hour * 60 + minute) * 60_000);
}
