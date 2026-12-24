import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Meter } from '../../components/charts/Meter'
import { Money } from '../../components/Money'
import { Button } from '../../components/ui/Button'
import { DataTable } from '../../components/ui/DataTable'
import { CompactSelect, Segmented } from '../../components/ui/Field'
import { Results } from '../../components/ui/Results'
import { Badge, Page } from '../../components/ui/States'
import { serverNow } from '../../lib/clock'
import { useText, useTitle } from '../../lib/prefs'
import { addDays, DEFAULT_ZONE, localDate } from '../../lib/time'
import { useFilters } from '../../lib/useFilters'
import { useQuery } from '../../lib/useQuery'
import { useSession } from '../auth/session'
import { matchesApi, type PanelMatch, type SalesStatus } from './api'
import { MatchForm } from './components/MatchForm'
import { Teams } from './components/Teams'
import { salesTone, seatCountOf } from './seats'
import { matchTitle } from './title'

const statuses: SalesStatus[] = ['onSale', 'scheduled', 'soldOut', 'closed', 'finished', 'cancelled']
const periods = ['upcoming', 'past', 'all'] as const

export default function MatchesPage() {
  const { t, of, fill, join, number, instant } = useText()
  useTitle(t.matches.title)
  const { user } = useSession()
  const navigate = useNavigate()
  const filters = useFilters()
  const [creating, setCreating] = useState(false)
  const status = statuses.find((s) => s === filters.get('status')) ?? null
  const period = periods.find((p) => p === filters.get('period')) ?? 'upcoming'
  const today = localDate(serverNow(), DEFAULT_ZONE)
  const search = {
    status,
    from: period === 'upcoming' ? today : null,
    to: period === 'past' ? addDays(today, -1) : null,
    page: filters.page,
  }
  const query = useQuery(JSON.stringify(search), (signal) => matchesApi.list(search, signal), { keep: true })

  const badge = (m: PanelMatch) => <Badge tone={salesTone[m.salesStatus]}>{t.matches.statuses[m.salesStatus]}</Badge>
  const sold = (m: PanelMatch) => (
    <span className="block min-w-[min(9rem,100%)]">
      <span className="mb-1.5 block text-sm tabular">
        {fill(t.matches.sold, { sold: number(m.sold), total: number(seatCountOf(m)) })}
      </span>
      <Meter value={m.sold} extra={m.held} total={seatCountOf(m)} />
    </span>
  )
  const competition = (m: PanelMatch) => join(of(m.competition.name), m.round && of(m.round))

  return (
    <Page
      title={t.matches.title}
      actions={
        user.role === 'admin' && (
          <Button variant="primary" icon="plus" onClick={() => setCreating(true)}>
            {t.matches.create}
          </Button>
        )
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented
          label={t.matches.period.label}
          value={period}
          onChange={(next) => filters.set({ period: next === 'upcoming' ? null : next })}
          options={periods.map((value) => ({ value, label: t.matches.period[value] }))}
        />
        <CompactSelect
          label={t.matches.status}
          className="w-44"
          value={status ?? ''}
          onChange={(e) => filters.set({ status: e.target.value })}
        >
          <option value="">{t.matches.anyStatus}</option>
          {statuses.map((s) => (
            <option key={s} value={s}>
              {t.matches.statuses[s]}
            </option>
          ))}
        </CompactSelect>
      </div>
      <Results query={query} onPage={(page) => filters.set({ page: String(page) })}>
        {(rows, busy) => (
          <DataTable
            label={t.matches.title}
            rows={rows}
            busy={busy}
            open={(m) => void navigate(`/matches/${m.id}`)}
            openLabel={(m) => join(t.matches.salesPage, of(matchTitle(m)))}
            columns={[
              { key: 'teams', head: t.orders.match, cell: (m) => <Teams match={m} /> },
              {
                key: 'when',
                head: t.bookings.columns.when,
                cell: (m) => (
                  <>
                    <span className="block whitespace-nowrap">{instant(m.kickoffAt, m.stadium.timeZone, 'dateTime')}</span>
                    <span className="text-sm text-ink-2">{competition(m)}</span>
                  </>
                ),
              },
              { key: 'status', head: t.matches.status, cell: badge },
              { key: 'sold', head: t.matches.sales.sold, cell: sold },
              {
                key: 'revenue',
                head: t.matches.revenue,
                className: 'text-end tabular whitespace-nowrap font-medium',
                cell: (m) => <Money minor={m.revenueMinor} />,
              },
            ]}
            phone={(m) => (
              <div className="grid grid-cols-1 gap-2">
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
                  <Teams match={m} />
                  {badge(m)}
                </div>
                <p className="text-sm text-ink-2">{join(instant(m.kickoffAt, m.stadium.timeZone, 'dateTime'), competition(m))}</p>
                <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1.5">
                  <span className="min-w-0 flex-[1_1_9rem]">{sold(m)}</span>
                  <Money minor={m.revenueMinor} className="font-medium" />
                </div>
              </div>
            )}
          />
        )}
      </Results>
      {creating && (
        <MatchForm
          onClose={() => setCreating(false)}
          onSaved={(match) => {
            setCreating(false)
            void navigate(`/matches/${match.id}`)
          }}
        />
      )}
    </Page>
  )
}
