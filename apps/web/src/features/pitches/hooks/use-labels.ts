"use client";

import { formatDay, formatInstant, localDateOf } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { fill } from "@/lib/text";
import { relativeDay } from "../domain/days";

/** The few ways the booking screens word days and hours, always on the pitch's own clock. */
export function useLabels(timeZone: string) {
  const locale = useLocale();
  const t = useMessages("pitches");

  const time = (iso: string) => formatInstant(iso, timeZone, locale, "time");
  const range = (startsAt: string, endsAt: string) =>
    fill(t.summary.period, { from: time(startsAt), to: time(endsAt) });

  return {
    time,
    range,
    /** "Today", "Tomorrow", or the weekday and date. */
    day: (date: string, today: string) => {
      const near = relativeDay(date, today);
      return near ? t.schedule[near] : formatDay(date, locale, "dateLong");
    },
    /** The same without the year, for a line that shares its place. */
    shortDay: (date: string, today: string) => {
      const near = relativeDay(date, today);
      return near ? t.schedule[near] : formatDay(date, locale, "weekday") + t.separator + formatDay(date, locale, "dayMonth");
    },
    dayOf: (iso: string) => localDateOf(iso, timeZone),
  };
}
