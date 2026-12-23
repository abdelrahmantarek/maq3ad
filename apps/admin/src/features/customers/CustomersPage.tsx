import { useState } from 'react'
import { useNavigate } from 'react-router'
import { DataTable } from '../../components/ui/DataTable'
import { OwnText } from '../../components/ui/OwnText'
import { Results } from '../../components/ui/Results'
import { SearchBox } from '../../components/ui/SearchBox'
import { Badge, Page } from '../../components/ui/States'
import { useText, useTitle } from '../../lib/prefs'
import { DEFAULT_ZONE } from '../../lib/time'
import { useDebounced } from '../../lib/useDebounced'
import { useFilters } from '../../lib/useFilters'
import { useQuery } from '../../lib/useQuery'
import { customersApi, type PanelCustomer } from './api'

export default function CustomersPage() {
  const { t, join, instant, number, fill } = useText()
  useTitle(t.customers.title)
  const navigate = useNavigate()
  const filters = useFilters()
  const [text, setText] = useState('')
  const search = { q: useDebounced(text.trim()) || undefined, page: filters.page }
  const query = useQuery(JSON.stringify(search), (signal) => customersApi.search(search, signal), { keep: true })

  const name = (c: PanelCustomer) => c.name ?? t.customers.unnamed
  const kind = (c: PanelCustomer) => <Badge tone={c.kind === 'member' ? 'accent' : 'plain'}>{t.customers.kinds[c.kind]}</Badge>
  const contact = (c: PanelCustomer) => (
    <span className="grid justify-items-start gap-0.5 text-sm">
      {c.emailMasked && <span className="code">{c.emailMasked}</span>}
      {c.phoneMasked && <span className="code">{c.phoneMasked}</span>}
      {!c.emailMasked && !c.phoneMasked && <span className="text-muted">{t.customers.notGiven}</span>}
    </span>
  )
  return (
    <Page title={t.customers.title} intro={t.customers.intro}>
      <SearchBox
        className="mb-4 max-w-xl"
        label={t.customers.searchLabel}
        hint={t.customer.phoneSearch}
        value={text}
        onChange={(value) => {
          setText(value)
          if (filters.page > 1) filters.set({ page: null })
        }}
      />
      <Results query={query} onPage={(page) => filters.set({ page: String(page) })}>
        {(rows, busy) => (
          <DataTable
            label={t.customers.title}
            rows={rows}
            busy={busy}
            open={(c) => void navigate(`/customers/${c.id}`)}
            openLabel={(c) => join(t.actions.details, name(c))}
            columns={[
              {
                key: 'name',
                head: t.customers.columns.name,
                cell: (c) => (
                  <span className="grid justify-items-start gap-1">
                    <OwnText className="max-w-56 font-semibold">{name(c)}</OwnText>
                    {kind(c)}
                  </span>
                ),
              },
              { key: 'contact', head: t.customers.columns.contact, cell: contact },
              { key: 'bookings', head: t.customers.columns.bookings, className: 'tabular', cell: (c) => number(c.bookings) },
              {
                key: 'last',
                head: t.customers.columns.lastActivity,
                className: 'whitespace-nowrap',
                cell: (c) => (c.lastActivityAt ? instant(c.lastActivityAt, DEFAULT_ZONE, 'date') : t.customers.notGiven),
              },
              {
                key: 'since',
                head: t.customers.columns.since,
                className: 'max-lg:hidden whitespace-nowrap text-ink-2',
                cell: (c) => instant(c.createdAt, DEFAULT_ZONE, 'date'),
              },
            ]}
            phone={(c) => (
              <div className="grid grid-cols-1 gap-1.5">
                <div className="flex items-start justify-between gap-3">
                  <OwnText className="min-w-0 font-semibold">{name(c)}</OwnText>
                  {kind(c)}
                </div>
                {contact(c)}
                <p className="flex flex-wrap justify-between gap-x-3 text-sm text-ink-2">
                  <span>{fill('{label} {n}', { label: t.customers.columns.bookings, n: number(c.bookings) })}</span>
                  {c.lastActivityAt && <span>{instant(c.lastActivityAt, DEFAULT_ZONE, 'date')}</span>}
                </p>
              </div>
            )}
          />
        )}
      </Results>
    </Page>
  )
}
