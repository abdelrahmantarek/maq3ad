import { Link } from 'react-router'
import { Bars } from '../../../components/charts/Bars'
import { Meter, Stat, Stats } from '../../../components/charts/Meter'
import { Money, Riyals } from '../../../components/Money'
import { LoadError, SkeletonRows } from '../../../components/ui/States'
import { useText } from '../../../lib/prefs'
import { DEFAULT_ZONE } from '../../../lib/time'
import { useQuery } from '../../../lib/useQuery'
import { overviewApi, type OverviewDays } from '../api'
import { Card } from './Card'

export function MatchesOverviewPanel({ days }: { days: OverviewDays }) {
  const { t, of, fill, day, instant, money, amountCompact, number, compact } = useText()
  const query = useQuery(`matches:${days}`, (signal) => overviewApi.matches(days, signal), { keep: true })
  const { data } = query
  if (query.error !== null) return <LoadError error={query.error} onRetry={query.reload} />
  if (!data) return <SkeletonRows rows={6} />
  const m = t.overview.matches
  const byDay = (value: 'tickets' | 'revenueMinor') =>
    data.byDay.map((d) => ({ key: d.date, tick: day(d.date, 'dayMonth'), label: day(d.date, 'dateMedium'), value: d[value] }))
  const first = data.byDay[0]
  const last = data.byDay[data.byDay.length - 1]
  return (
    <div aria-busy={query.loading} className={`grid gap-4 transition-opacity lg:grid-cols-2 ${query.stale ? 'opacity-60' : ''}`}>
      <Card className="lg:col-span-2">
        <Stats>
          <Stat wide label={m.revenue} value={<Money minor={data.revenueMinor} />} />
          <Stat label={m.ticketsSold} value={number(data.ticketsSold)} />
          <Stat label={m.upcoming} value={number(data.upcoming)} />
        </Stats>
        {first && last && (
          <p className="mt-4 border-t border-line pt-3 text-sm text-ink-2">
            {fill(t.overview.rangeText, { from: day(first.date, 'dateMedium'), to: day(last.date, 'dateMedium') })}
          </p>
        )}
      </Card>
      <Card>
        <Bars title={m.ticketsByDay} head={[t.overview.date, m.ticketsSold]} bars={byDay('tickets')} format={number} axis={compact} />
      </Card>
      <Card>
        <Bars
          title={m.revenueByDay}
          unit={<Riyals />}
          head={[t.overview.date, m.revenue]}
          bars={byDay('revenueMinor')}
          format={money}
          axis={amountCompact}
          show={(minor) => <Money minor={minor} />}
        />
      </Card>
      <Card className="lg:col-span-2">
        <h2 className="mb-3 font-semibold">{m.fill}</h2>
        {data.byMatch.length === 0 && <p className="text-ink-2">{m.empty}</p>}
        <ul className="grid gap-x-10 gap-y-4 lg:grid-cols-2">
          {data.byMatch.map((row) => (
            <li key={row.matchId}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <Link to={`/matches/${row.matchId}`} className="inline-flex min-h-9 items-center font-medium pointer-coarse:max-lg:min-h-11 underline decoration-line-strong underline-offset-4">
                  {of(row.title)}
                </Link>
                <Money minor={row.revenueMinor} />
              </div>
              <Meter className="my-1.5" value={row.sold} total={row.seatCount} />
              <p className="flex flex-wrap justify-between gap-x-3 text-sm text-ink-2">
                <span>{fill(t.matches.sold, { sold: number(row.sold), total: number(row.seatCount) })}</span>
                <span>{instant(row.kickoffAt, DEFAULT_ZONE, 'dayMonth')}</span>
              </p>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
