import { useState } from 'react'
import { Money } from '../../components/Money'
import { DataTable } from '../../components/ui/DataTable'
import { SelectField } from '../../components/ui/Field'
import { OwnText } from '../../components/ui/OwnText'
import { Results } from '../../components/ui/Results'
import { SearchBox } from '../../components/ui/SearchBox'
import { Badge, Page } from '../../components/ui/States'
import { useText, useTitle } from '../../lib/prefs'
import { DEFAULT_ZONE } from '../../lib/time'
import { useDebounced } from '../../lib/useDebounced'
import { useFilters } from '../../lib/useFilters'
import { useQuery } from '../../lib/useQuery'
import { matchesApi } from '../matches/api'
import { matchTitle } from '../matches/title'
import { ordersApi, type OrderStatus, type PanelTicketOrder } from './api'
import { OrderPanel } from './components/OrderPanel'
import { orderTone } from './look'

const statuses: OrderStatus[] = ['confirmed', 'pendingPayment', 'cancelled', 'expired']

export default function OrdersPage() {
  const { t, of, join, instant, number, count } = useText()
  useTitle(t.orders.title)
  const filters = useFilters()
  const [text, setText] = useState('')
  const typed = useDebounced(text.trim())
  const status = statuses.find((s) => s === filters.get('status'))
  const matchId = filters.get('match') ?? undefined
  const open = filters.get('open')
  const search = { q: typed || undefined, status: status && [status], matchId, page: filters.page }
  const query = useQuery(JSON.stringify(search), (signal) => ordersApi.search(search, signal), { keep: true })
  const matches = useQuery('matches', (signal) => matchesApi.list({ pageSize: 100 }, signal))
  const who = (o: PanelTicketOrder) => o.customer?.name ?? t.customer.anonymous

  return (
    <Page title={t.orders.title} beside={!!open}>
      <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.5fr)]">
        <SearchBox
          className="col-span-full lg:col-span-1"
          label={t.orders.searchLabel}
          hint={t.customer.phoneSearch}
          value={text}
          onChange={(value) => {
            setText(value)
            if (filters.page > 1) filters.set({ page: null })
          }}
        />
        <SelectField label={t.orders.status} value={status ?? ''} onChange={(e) => filters.set({ status: e.target.value })}>
          <option value="">{t.orders.anyStatus}</option>
          {statuses.map((s) => (
            <option key={s} value={s}>
              {t.orders.statuses[s]}
            </option>
          ))}
        </SelectField>
        <SelectField label={t.orders.match} value={matchId ?? ''} onChange={(e) => filters.set({ match: e.target.value })}>
          <option value="">{t.orders.anyMatch}</option>
          {matches.data?.items.map((m) => (
            <option key={m.id} value={m.id}>
              {join(of(matchTitle(m)), instant(m.kickoffAt, m.stadium.timeZone, 'dayMonth'))}
            </option>
          ))}
        </SelectField>
      </div>
      <Results query={query} onPage={(page) => filters.set({ page: String(page) })}>
        {(rows, busy) => (
          <DataTable
            label={t.orders.title}
            rows={rows}
            busy={busy}
            selected={open}
            open={(row) => filters.set({ open: row.id })}
            openLabel={(row) => join(t.actions.details, who(row), row.code)}
            columns={[
              {
                key: 'customer',
                head: t.orders.columns.customer,
                cell: (o) => (
                  <>
                    <OwnText className="max-w-48 font-semibold">{who(o)}</OwnText>
                    <span className="code text-sm text-ink-2">{o.code}</span>
                  </>
                ),
              },
              {
                key: 'match',
                head: t.orders.columns.match,
                cell: (o) => (
                  <>
                    <span className="block">{of(o.match.title)}</span>
                    <span className="text-sm text-ink-2">{instant(o.match.kickoffAt, DEFAULT_ZONE, 'dateTime')}</span>
                  </>
                ),
              },
              { key: 'seats', head: t.orders.columns.seats, className: 'tabular', cell: (o) => number(o.seats) },
              {
                key: 'status',
                head: t.orders.columns.status,
                cell: (o) => <Badge tone={orderTone[o.status]}>{t.orders.statuses[o.status]}</Badge>,
              },
              {
                key: 'created',
                head: t.orders.columns.created,
                className: 'max-lg:hidden whitespace-nowrap text-ink-2',
                cell: (o) => instant(o.createdAt, DEFAULT_ZONE, 'dateTime'),
              },
              {
                key: 'total',
                head: t.orders.columns.total,
                className: 'text-end tabular whitespace-nowrap font-medium',
                cell: (o) => <Money minor={o.totalMinor} />,
              },
            ]}
            phone={(o) => (
              <div className="grid grid-cols-1 gap-1.5">
                <div className="flex items-start justify-between gap-3">
                  <OwnText className="min-w-0 font-semibold">{who(o)}</OwnText>
                  <Money minor={o.totalMinor} className="font-medium" />
                </div>
                <p className="text-sm text-ink-2">
                  {join(of(o.match.title), instant(o.match.kickoffAt, DEFAULT_ZONE, 'dayMonth'), count(o.seats, t.orders.seats))}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone={orderTone[o.status]}>{t.orders.statuses[o.status]}</Badge>
                  <span className="code text-sm text-ink-2">{o.code}</span>
                </div>
              </div>
            )}
          />
        )}
      </Results>
      {open && <OrderPanel key={open} id={open} onClose={() => filters.set({ open: null })} onChanged={query.reload} />}
    </Page>
  )
}
