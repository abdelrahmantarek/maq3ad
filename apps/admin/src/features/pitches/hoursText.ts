import type { TextTools } from '../../lib/prefs'
import { DAY_MINUTES, WEEK_ORDER } from '../../lib/time'
import type { OpeningHours } from './api'
import { spanOf } from './hours'

/** Weekdays are formatted from a week that started on a Sunday. */
export const weekdayDate = (weekday: number) => `2027-01-${String(3 + weekday).padStart(2, '0')}`

/** Opening hours in as few lines as they need: days in a row with the same hours share one. */
export function hoursLines(hours: OpeningHours[], { t, day, clock }: Pick<TextTools, 't' | 'day' | 'clock'>): { days: string; time: string }[] {
  const groups: { first: number; last: number; time: string }[] = []
  for (const weekday of WEEK_ORDER) {
    const open = hours.find((h) => h.weekday === weekday)
    const span = open && spanOf(open)
    const time = !span
      ? t.pitches.closed
      : span.closes - span.opens === DAY_MINUTES
        ? t.pitches.allDay
        : `${clock(span.opens)} – ${clock(span.closes)}`
    const last = groups.at(-1)
    if (last?.time === time) last.last = weekday
    else groups.push({ first: weekday, last: weekday, time })
  }
  const name = (weekday: number) => day(weekdayDate(weekday), 'weekday')
  return groups.map((g) => ({
    days: groups.length === 1 ? t.pitches.everyDay : g.first === g.last ? name(g.first) : `${name(g.first)} – ${name(g.last)}`,
    time: g.time,
  }))
}
