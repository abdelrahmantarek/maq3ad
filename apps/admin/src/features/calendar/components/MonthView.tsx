import type { ReactNode } from 'react'
import { Money } from '../../../components/Money'
import { Icon } from '../../../components/ui/Icon'
import { LoadError, Skeleton } from '../../../components/ui/States'
import { useText } from '../../../lib/prefs'
import { monthOf, monthWeeks } from '../../../lib/time'
import { useQuery } from '../../../lib/useQuery'
import { calendarApi } from '../api'

/** How busy each day is: the count in words, and a bar that makes the month readable at a glance. */
export function MonthView({
  month,
  facilityId,
  pitchId,
  today,
  wide,
  onDay,
}: {
  month: string
  facilityId: string | null
  pitchId: string | null
  today: string
  wide: boolean
  onDay: (date: string) => void
}) {
  const { t, join, day, count, number, money, fill } = useText()
  const query = useQuery(`${month}|${facilityId}|${pitchId}`, (signal) => calendarApi.month({ month, facilityId, pitchId }, signal))
  const days = new Map(query.data?.days.map((d) => [d.date, d]))
  const all = query.data?.days ?? []
  const peak = Math.max(1, ...all.map((d) => d.bookings))
  const busiest = all.reduce<(typeof all)[number] | null>((best, d) => (d.bookings > (best?.bookings ?? 0) ? d : best), null)
  const weeks = monthWeeks(month)

  if (query.error && !query.data) return <LoadError error={query.error} onRetry={query.reload} />

  const total = (key: 'bookings' | 'revenueMinor') => all.reduce((sum, d) => sum + d[key], 0)
  const facts: [string, ReactNode][] = [
    [t.nav.bookings, query.data ? number(total('bookings')) : null],
    [t.calendar.month.revenue, query.data ? <Money minor={total('revenueMinor')} /> : null],
    [t.calendar.month.busiest, query.data ? (busiest ? day(busiest.date, 'dateMedium') : '–') : null],
  ]

  return (
    <div className="mx-auto w-full max-w-7xl px-3 py-4 md:px-6 md:py-5">
      <dl className="mb-4 flex flex-wrap gap-x-10 gap-y-3">
        {facts.map(([term, value]) => (
          <div key={term}>
            <dt className="text-sm text-ink-2">{term}</dt>
            <dd className="text-xl font-semibold">{value ?? <Skeleton className="mt-1 h-6 w-28" />}</dd>
          </div>
        ))}
      </dl>
      <div
        role="grid"
        aria-label={day(`${month}-01`, 'month')}
        aria-busy={query.loading}
        className="overflow-hidden rounded-xl border border-line bg-surface max-[21rem]:-mx-2"
      >
        <div role="row" className="grid grid-cols-7 border-b border-line text-center text-[min(0.875rem,3.4vw)] text-ink-2">
          {weeks[0].map((date) => (
            <span key={date} role="columnheader" className="truncate px-0.5 py-2 md:px-1">
              {day(date, wide ? 'weekday' : 'weekdayShort')}
            </span>
          ))}
        </div>
        {weeks.map((week) => (
          <div key={week[0]} role="row" className="grid grid-cols-7 border-b border-line last:border-b-0">
            {week.map((date) => {
              const inside = monthOf(date) === month
              const info = days.get(date)
              return (
                <div key={date} role="gridcell" className="min-w-0 border-s border-line first:border-s-0">
                  {!inside ? (
                    <div className="hatch h-full min-h-18 bg-sunken/60 md:min-h-26" />
                  ) : (
                    <button
                      type="button"
                      data-day={date}
                      onClick={() => onDay(date)}
                      aria-label={join(
                        fill(t.calendar.month.open, { date: day(date, 'dateMedium') }),
                        info && count(info.bookings, t.calendar.month.bookings),
                        info && money(info.revenueMinor),
                        !!info && info.blocks > 0 && count(info.blocks, t.calendar.month.blocks),
                      )}
                      className="touch-area flex h-full min-h-18 w-full flex-col items-stretch gap-1 p-1.5 text-start hover:bg-raised md:min-h-26 md:p-2.5"
                    >
                      <span className="flex items-center justify-between gap-1">
                        <span
                          className={`flex size-7 items-center justify-center rounded-full text-sm font-semibold ${
                            date === today ? 'bg-accent text-accent-ink' : ''
                          }`}
                        >
                          {day(date, 'day')}
                        </span>
                        {info && info.blocks > 0 && <Icon name="block" className="size-4 text-muted max-xs:hidden" />}
                      </span>
                      {info ? (
                        <>
                          <span className="mt-auto truncate text-sm font-medium max-md:text-center">
                            {wide ? count(info.bookings, t.calendar.month.bookings) : info.bookings > 0 ? number(info.bookings) : ''}
                          </span>
                          {wide && (
                            <span className="truncate text-sm text-ink-2">{info.revenueMinor > 0 ? <Money minor={info.revenueMinor} compact /> : ' '}</span>
                          )}
                          <span className="h-1 overflow-hidden rounded-full bg-raised">
                            <span className="block h-full rounded-full bg-(--chart)" style={{ width: `${(info.bookings / peak) * 100}%` }} />
                          </span>
                        </>
                      ) : (
                        <Skeleton className="mt-auto h-4" />
                      )}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
