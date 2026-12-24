import { Bars } from '../../../components/charts/Bars'
import { Meter, Stat, Stats } from '../../../components/charts/Meter'
import { Money, Riyals } from '../../../components/Money'
import { LoadError, SkeletonRows } from '../../../components/ui/States'
import { useText } from '../../../lib/prefs'
import { useQuery } from '../../../lib/useQuery'
import { overviewApi, type OverviewDays } from '../api'
import { Card } from './Card'

export function PitchesOverviewPanel({ days }: { days: OverviewDays }) {
  const { t, of, fill, day, clock, money, amountCompact, number, compact, percent } = useText()
  const query = useQuery(`pitches:${days}`, (signal) => overviewApi.pitches(days, signal), { keep: true })
  const { data } = query
  if (query.error !== null) return <LoadError error={query.error} onRetry={query.reload} />
  if (!data) return <SkeletonRows rows={6} />
  const p = t.overview.pitches
  const byDay = (value: 'bookings' | 'revenueMinor') =>
    data.byDay.map((d) => ({ key: d.date, tick: day(d.date, 'dayMonth'), label: day(d.date, 'dateMedium'), value: d[value] }))
  return (
    <div aria-busy={query.loading} className={`grid gap-4 transition-opacity lg:grid-cols-2 ${query.stale ? 'opacity-60' : ''}`}>
      <Card className="lg:col-span-2">
        <Stats>
          <Stat wide label={p.revenue} value={<Money minor={data.totals.revenueMinor} />} />
          <Stat label={p.bookings} value={number(data.totals.bookings)} />
          <Stat label={p.occupancy} value={percent(data.totals.occupancyPercent)} hint={p.occupancyHint} />
          <Stat label={p.cancelled} value={number(data.totals.cancelled)} />
          <Stat label={p.noShow} value={number(data.totals.noShow)} />
        </Stats>
        <p className="mt-4 border-t border-line pt-3 text-sm text-ink-2">
          {fill(t.overview.rangeText, { from: day(data.from, 'dateMedium'), to: day(data.to, 'dateMedium') })}
        </p>
      </Card>
      <Card>
        <Bars
          title={p.revenueByDay}
          unit={<Riyals />}
          head={[t.overview.date, p.revenue]}
          bars={byDay('revenueMinor')}
          format={money}
          axis={amountCompact}
          show={(minor) => <Money minor={minor} />}
        />
      </Card>
      <Card>
        <Bars title={p.bookingsByDay} head={[t.overview.date, p.bookings]} bars={byDay('bookings')} format={number} axis={compact} />
      </Card>
      {/* A list as long as there are pitches: beside it any other card would be mostly empty. */}
      <Card className="lg:col-span-2">
        <h2 className="mb-3 font-semibold">{p.byPitch}</h2>
        <ul className="grid gap-x-10 gap-y-4 lg:grid-cols-2">
          {data.byPitch.map((row) => (
            <li key={row.pitchId}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="font-medium">{of(row.name)}</span>
                <Money minor={row.revenueMinor} />
              </div>
              <Meter className="my-1.5" value={row.occupancyPercent} total={100} />
              <p className="flex flex-wrap justify-between gap-x-3 text-sm text-ink-2">
                <span>
                  {p.occupancy} {percent(row.occupancyPercent)}
                </span>
                <span>
                  {p.bookings} {number(row.bookings)}
                </span>
              </p>
            </li>
          ))}
        </ul>
      </Card>
      <Card className="lg:col-span-2">
        <Bars
          title={p.byHour}
          head={[p.hour, p.bookings]}
          bars={data.byHour.map((h) => ({
            key: String(h.hour),
            tick: clock(h.hour * 60, 'hour'),
            label: `${clock(h.hour * 60)} – ${clock(h.hour * 60 + 60)}`,
            value: h.bookings,
          }))}
          format={number}
          axis={compact}
        />
      </Card>
    </div>
  )
}
