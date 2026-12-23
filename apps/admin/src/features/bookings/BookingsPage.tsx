import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { DataTable } from '../../components/ui/DataTable'
import { SelectField, TextField } from '../../components/ui/Field'
import { OwnText } from '../../components/ui/OwnText'
import { Results } from '../../components/ui/Results'
import { SearchBox } from '../../components/ui/SearchBox'
import { Page } from '../../components/ui/States'
import { serverNow } from '../../lib/clock'
import { useText, useTitle } from '../../lib/prefs'
import { DEFAULT_ZONE, isDateKey, localDate } from '../../lib/time'
import { useDebounced } from '../../lib/useDebounced'
import { useFilters } from '../../lib/useFilters'
import { useQuery } from '../../lib/useQuery'
import { usePitches } from '../pitches/usePitches'
import { bookingsApi, type PanelBookingEvent, type PitchBookingStatus } from './api'
import { BookingBadge } from './components/BookingBadge'
import { BookingPanel } from './components/BookingPanel'
import { NewBookingDialog } from './components/NewBookingDialog'

const statuses: PitchBookingStatus[] = ['confirmed', 'pendingPayment', 'held', 'completed', 'noShow', 'cancelled', 'expired']

export default function BookingsPage() {
  const { t, of, join, money, instant, range } = useText()
  useTitle(t.bookings.title)
  const filters = useFilters()
  const [text, setText] = useState('')
  const [creating, setCreating] = useState(false)
  const pitches = usePitches()

  const typed = useDebounced(text.trim())
  const status = statuses.find((s) => s === filters.get('status'))
  const pitchId = filters.get('pitch') ?? undefined
  const from = isDateKey(filters.get('from')) ? (filters.get('from') as string) : undefined
  const to = isDateKey(filters.get('to')) ? (filters.get('to') as string) : undefined
  const open = filters.get('open')
  const search = { q: typed || undefined, status: status && [status], pitchId, from, to, page: filters.page }
  const query = useQuery(JSON.stringify(search), (signal) => bookingsApi.search(search, signal), { keep: true })

  const pitchOf = (id: string) => pitches.data?.find((p) => p.id === id)
  const nameOf = (id: string) => of(pitchOf(id)?.name ?? { ar: '', en: '' })
  const zoneOf = (id: string) => pitchOf(id)?.facility.timeZone ?? DEFAULT_ZONE
  const who = (b: PanelBookingEvent) => b.customer?.name ?? (b.status === 'held' ? t.calendar.heldName : t.customer.anonymous)
  const filtered = !!(text || status || pitchId || from || to)

  return (
    <Page
      title={t.bookings.title}
      beside={!!open}
      actions={
        <Button variant="primary" icon="plus" onClick={() => setCreating(true)}>
          {t.bookings.create.title}
        </Button>
      }
    >
      <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-3 md:grid-cols-4 lg:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))]">
        <SearchBox
          className="col-span-full lg:col-span-1"
          label={t.bookings.searchLabel}
          hint={t.customer.phoneSearch}
          value={text}
          onChange={(value) => {
            setText(value)
            if (filters.page > 1) filters.set({ page: null })
          }}
        />
        <SelectField label={t.bookings.status} value={status ?? ''} onChange={(e) => filters.set({ status: e.target.value })}>
          <option value="">{t.bookings.anyStatus}</option>
          {statuses.map((s) => (
            <option key={s} value={s}>
              {t.bookings.statuses[s]}
            </option>
          ))}
        </SelectField>
        <SelectField label={t.bookings.columns.pitch} value={pitchId ?? ''} onChange={(e) => filters.set({ pitch: e.target.value })}>
          <option value="">{t.calendar.allPitches}</option>
          {pitches.data?.map((p) => (
            <option key={p.id} value={p.id}>
              {of(p.name)}
            </option>
          ))}
        </SelectField>
        <TextField label={t.bookings.from} type="date" max={to} value={from ?? ''} onChange={(e) => filters.set({ from: e.target.value })} />
        <TextField label={t.bookings.to} type="date" min={from} value={to ?? ''} onChange={(e) => filters.set({ to: e.target.value })} />
      </div>
      {filtered && (
        <Button
          variant="quiet"
          small
          icon="close"
          className="mb-3"
          onClick={() => {
            setText('')
            filters.set({ status: null, pitch: null, from: null, to: null })
          }}
        >
          {t.actions.clear}
        </Button>
      )}

      <Results query={query} onPage={(page) => filters.set({ page: String(page) })}>
        {(rows, busy) => (
          <DataTable
            label={t.bookings.title}
            rows={rows}
            busy={busy}
            selected={open}
            open={(row) => filters.set({ open: row.id })}
            openLabel={(row) => join(t.actions.details, who(row), row.code)}
            columns={[
              {
                key: 'customer',
                head: t.bookings.columns.customer,
                cell: (b) => (
                  <>
                    <OwnText className="max-w-48 font-semibold">{who(b)}</OwnText>
                    <span className="code text-sm text-ink-2">{b.code}</span>
                  </>
                ),
              },
              {
                key: 'when',
                head: t.bookings.columns.when,
                className: 'whitespace-nowrap',
                cell: (b) => (
                  <>
                    <span className="block">{instant(b.startsAt, zoneOf(b.pitchId), 'date')}</span>
                    <span className="text-sm text-ink-2">{range(b.startsAt, b.endsAt, zoneOf(b.pitchId))}</span>
                  </>
                ),
              },
              { key: 'pitch', head: t.bookings.columns.pitch, cell: (b) => nameOf(b.pitchId) },
              { key: 'status', head: t.bookings.columns.status, cell: (b) => <BookingBadge booking={b} /> },
              {
                key: 'source',
                head: t.bookings.panel.source,
                className: 'max-lg:hidden whitespace-nowrap',
                cell: (b) => t.bookings.source[b.source],
              },
              {
                key: 'total',
                head: t.bookings.columns.total,
                className: 'text-end tabular whitespace-nowrap font-medium',
                cell: (b) => money(b.totalMinor),
              },
            ]}
            phone={(b) => (
              <div className="grid grid-cols-1 gap-1.5">
                <div className="flex items-start justify-between gap-3">
                  <OwnText className="min-w-0 font-semibold">{who(b)}</OwnText>
                  <span className="font-medium whitespace-nowrap">{money(b.totalMinor)}</span>
                </div>
                <p className="text-sm text-ink-2">
                  {join(nameOf(b.pitchId), instant(b.startsAt, zoneOf(b.pitchId), 'dayMonth'), range(b.startsAt, b.endsAt, zoneOf(b.pitchId)))}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <BookingBadge booking={b} />
                  <span className="code text-sm text-ink-2">{b.code}</span>
                </div>
              </div>
            )}
          />
        )}
      </Results>

      {open && <BookingPanel key={open} id={open} onClose={() => filters.set({ open: null })} onChanged={query.reload} />}
      {creating && (
        <NewBookingDialog
          initial={{ pitchId: pitchId ?? '', date: localDate(serverNow(), DEFAULT_ZONE), at: null }}
          onClose={() => setCreating(false)}
          onDone={(booking) => {
            setCreating(false)
            query.reload()
            filters.set({ open: booking.id })
          }}
        />
      )}
    </Page>
  )
}
