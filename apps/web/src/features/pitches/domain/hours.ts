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

const day = 24 * 60;
const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const timeOf = (minutes: number) =>
  [Math.floor(minutes / 60), minutes % 60].map((part) => String(part).padStart(2, "0")).join(":");

type Span = { from: number; to: number };

/** When a pitch is open on a weekday, in minutes; the hours after midnight belong to the next day. */
function openSpans(hours: OpeningHours[], weekday: number): Span[] {
  const of = (which: number) => {
    const entry = hours.find((item) => item.weekday === which);
    if (!entry) return null;
    const [from, closes] = [minutesOf(entry.opens), minutesOf(entry.closes)];
    return { from, to: closes > from ? closes : day + closes };
  };
  const before = of((weekday + 6) % 7);
  const own = of(weekday);
  const spans = [
    ...(before && before.to > day ? [{ from: 0, to: before.to - day }] : []),
    ...(own ? [{ from: own.from, to: Math.min(own.to, day) }] : []),
  ];
  // A pitch that never closes is open in one stretch.
  return spans.length === 2 && spans[0]!.to >= spans[1]!.from ? [{ from: 0, to: day }] : spans;
}

/**
 * Peak rules in display order, kept to the hours the pitch is open: a rule may run to midnight
 * on a pitch that closes at ten. "Every day" and "all day" are recognised, and what falls
 * outside the opening hours altogether is left out.
 */
export function describePeak(rules: PeakRule[], hours: OpeningHours[]): PeakPeriod[] {
  const openDays = weekOrder.filter((weekday) => openSpans(hours, weekday).length > 0);
  return rules.flatMap((rule) => {
    const ruled = { from: minutesOf(rule.from), to: minutesOf(rule.to) || day };
    // Days whose peak is the same share a line.
    const lines = new Map<string, { span: Span; allDay: boolean; weekdays: Weekday[] }>();
    for (const weekday of openDays) {
      if (!rule.weekdays.includes(weekday)) continue;
      const open = openSpans(hours, weekday);
      const peak = open
        .map((span) => ({ from: Math.max(span.from, ruled.from), to: Math.min(span.to, ruled.to) }))
        .filter((span) => span.from < span.to);
      const allDay = open.every((span) => span.from >= ruled.from && span.to <= ruled.to);
      for (const span of allDay ? [{ from: 0, to: day }] : peak) {
        const key = `${allDay}:${span.from}:${span.to}`;
        const line = lines.get(key);
        if (line) line.weekdays.push(weekday);
        else lines.set(key, { span, allDay, weekdays: [weekday] });
      }
    }
    return [...lines.values()].map(({ span, allDay, weekdays }) => ({
      everyDay: weekdays.length === openDays.length && weekOrder.every((weekday) => rule.weekdays.includes(weekday)),
      weekdays: inSequence(weekdays),
      allDay,
      from: timeOf(span.from),
      to: timeOf(span.to),
    }));
  });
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
