import { DAY_MINUTES, localDate, localMinutes, parseTime, weekdayOf } from '../../lib/time'
import type { OpeningHours, PeakRule } from './api/types'

/** Opening and closing minutes of a weekday; closing passes 1440 when it runs past midnight. */
export function spanOf(hours: Pick<OpeningHours, 'opens' | 'closes'>): { opens: number; closes: number } {
  const opens = parseTime(hours.opens)
  const closes = parseTime(hours.closes)
  return { opens, closes: closes <= opens ? closes + DAY_MINUTES : closes }
}

/** Whether a slot that starts at an instant is charged the peak price. */
export function isPeak(start: number, rules: PeakRule[], timeZone: string): boolean {
  const weekday = weekdayOf(localDate(start, timeZone))
  const minute = localMinutes(start, timeZone)
  return rules.some((rule) => {
    const from = parseTime(rule.from)
    let to = parseTime(rule.to)
    if (to <= from) to += DAY_MINUTES
    return (
      (rule.weekdays.includes(weekday) && minute >= from && minute < to) ||
      (rule.weekdays.includes((weekday + 6) % 7) && minute + DAY_MINUTES < to)
    )
  })
}
