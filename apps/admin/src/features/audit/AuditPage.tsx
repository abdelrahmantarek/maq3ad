import { Link } from 'react-router'
import { DataTable } from '../../components/ui/DataTable'
import { SelectField, TextField } from '../../components/ui/Field'
import { OwnText } from '../../components/ui/OwnText'
import { Results } from '../../components/ui/Results'
import { Page } from '../../components/ui/States'
import { isolate, shortId } from '../../lib/format'
import { useText, useTitle } from '../../lib/prefs'
import { DEFAULT_ZONE, isDateKey } from '../../lib/time'
import { useFilters } from '../../lib/useFilters'
import { useQuery } from '../../lib/useQuery'
import { staffApi } from '../staff/api'
import { auditApi, type AuditEntry } from './api'

/** Where the thing an entry is about can be opened. */
const paths: Record<string, (id: string) => string> = {
  pitchBooking: (id) => `/bookings?open=${id}`,
  ticketOrder: (id) => `/orders?open=${id}`,
  match: (id) => `/matches/${id}`,
  stadium: (id) => `/stadiums/${id}`,
  customer: (id) => `/customers/${id}`,
}

/** The only entries whose text somebody typed. */
const REASONS = ['customer.erase', 'pitchBooking.eraseContact']

/** Notes of the server are for whoever looks into an incident; they stay as written, and say so. */
function Details({ entry }: { entry: AuditEntry }) {
  const { t } = useText()
  if (!entry.summary) return null
  const typed = REASONS.includes(entry.action)
  return (
    <span className="block text-sm">
      <span className="block text-ink-2">{typed ? t.audit.reason : t.audit.technical}</span>
      {typed ? (
        <span className="block" dir="auto">
          {entry.summary}
        </span>
      ) : (
        <code className="inline-block max-w-full font-mono text-[0.8125rem] wrap-anywhere" dir="ltr">
          {entry.summary}
        </code>
      )}
    </span>
  )
}

export default function AuditPage() {
  const { t, of, fill, instant, join } = useText()
  useTitle(t.audit.title)
  const filters = useFilters()
  const date = (name: string) => (isDateKey(filters.get(name)) ? filters.get(name) : null)
  const search = {
    actorId: filters.get('actor'),
    action: filters.get('action'),
    from: date('from'),
    to: date('to'),
    page: filters.page,
    pageSize: 50,
  }
  const query = useQuery(JSON.stringify(search), (signal) => auditApi.list(search, signal), { keep: true })
  const staff = useQuery('staff', (signal) => staffApi.list(signal))

  const actionOf = (e: AuditEntry) => t.audit.actions[e.action] ?? e.action
  const subject = (e: AuditEntry) => {
    const kind = t.audit.kinds[e.subject.kind] ?? e.subject.kind
    const name = e.subject.name && of(e.subject.name)
    const label = name ?? e.subject.code ?? shortId(e.subject.id)
    const path = paths[e.subject.kind]
    const reference = name ? <bdi>{name}</bdi> : <span className="code">{label}</span>
    return (
      <span className={name ? '' : 'sm:whitespace-nowrap'}>
        <span className="text-ink-2">{kind}</span>{' '}
        {path ? (
          <Link
            to={path(e.subject.id)}
            aria-label={fill(t.audit.open, { code: `${kind} ${label}` })}
            className="touch-area inline-flex min-h-6 items-center underline decoration-line-strong underline-offset-4 hover:decoration-accent"
          >
            {reference}
          </Link>
        ) : (
          reference
        )}
      </span>
    )
  }

  return (
    <Page title={t.audit.title} intro={t.audit.intro}>
      <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-3 lg:grid-cols-4">
        <SelectField label={t.audit.actor} value={search.actorId ?? ''} onChange={(e) => filters.set({ actor: e.target.value })}>
          <option value="">{t.audit.anyActor}</option>
          {staff.data?.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </SelectField>
        <SelectField label={t.audit.action} value={search.action ?? ''} onChange={(e) => filters.set({ action: e.target.value })}>
          <option value="">{t.audit.anyAction}</option>
          {Object.entries(t.audit.actions).map(([action, label]) => (
            <option key={action} value={action}>
              {label}
            </option>
          ))}
        </SelectField>
        <TextField label={t.audit.from} type="date" max={search.to ?? undefined} value={search.from ?? ''} onChange={(e) => filters.set({ from: e.target.value })} />
        <TextField label={t.audit.to} type="date" min={search.from ?? undefined} value={search.to ?? ''} onChange={(e) => filters.set({ to: e.target.value })} />
      </div>
      <Results query={query} onPage={(page) => filters.set({ page: String(page) })}>
        {(rows, busy) => (
          <DataTable
            label={t.audit.title}
            rows={rows}
            busy={busy}
            columns={[
              {
                key: 'at',
                head: t.audit.columns.at,
                className: 'whitespace-nowrap tabular text-ink-2',
                cell: (e) => <time dateTime={e.at}>{instant(e.at, DEFAULT_ZONE, 'dateTime')}</time>,
              },
              { key: 'actor', head: t.audit.columns.actor, cell: (e) => <OwnText className="max-w-40 font-medium">{e.actor.name}</OwnText> },
              {
                key: 'action',
                head: t.audit.columns.action,
                cell: (e) => (
                  <>
                    {actionOf(e)}
                    {/* A tablet has no room for the last column. */}
                    <span className="mt-1 block lg:hidden">
                      <Details entry={e} />
                    </span>
                  </>
                ),
              },
              { key: 'subject', head: t.audit.columns.subject, cell: subject },
              { key: 'summary', head: t.audit.columns.summary, className: 'max-lg:hidden', cell: (e) => <Details entry={e} /> },
            ]}
            phone={(e) => (
              <div className="grid grid-cols-1 gap-1">
                <p className="font-medium">{actionOf(e)}</p>
                <p className="text-sm">{subject(e)}</p>
                <Details entry={e} />
                <p className="text-sm text-ink-2">{join(isolate(e.actor.name), instant(e.at, DEFAULT_ZONE, 'dateTime'))}</p>
              </div>
            )}
          />
        )}
      </Results>
    </Page>
  )
}
