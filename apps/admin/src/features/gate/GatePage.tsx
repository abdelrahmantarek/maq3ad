import { useEffect, useRef, useState } from 'react'
import { Meter } from '../../components/charts/Meter'
import { Button } from '../../components/ui/Button'
import { SelectField, TextField } from '../../components/ui/Field'
import { Icon } from '../../components/ui/Icon'
import { ActionError, Empty, LoadError, Page, SkeletonRows } from '../../components/ui/States'
import { serverNow } from '../../lib/clock'
import { useText, useTitle } from '../../lib/prefs'
import { addDays, DEFAULT_ZONE, HOUR, isoSeconds, localDate } from '../../lib/time'
import { useAction } from '../../lib/useAction'
import { useFilters } from '../../lib/useFilters'
import { useMedia } from '../../lib/useMedia'
import { useQuery } from '../../lib/useQuery'
import { matchesApi, type PanelMatch } from '../matches/api'
import { matchTitle } from '../matches/title'
import { gateApi, type CheckInResult } from './api'
import { normalizeCode } from './code'
import { Scanner } from './components/Scanner'
import { Verdict } from './components/Verdict'
import { createDetector } from './detector'
import { looks } from './looks'

const STATS_EVERY = 15_000
const RECENT = 6

/** The match being played or the next one: a match stays first until about when it ends. */
const nearest = (matches: PanelMatch[], now: number) =>
  matches.find((m) => Date.parse(m.kickoffAt) + 3 * HOUR > now) ?? matches[0]

async function loadMatches(asked: string | null, signal: AbortSignal): Promise<PanelMatch[]> {
  const from = localDate(serverNow() - 3 * HOUR, DEFAULT_ZONE)
  const to = addDays(localDate(serverNow(), DEFAULT_ZONE), 1)
  const { items } = await matchesApi.list({ from, to, pageSize: 100 }, signal)
  const open = items.filter((m) => m.salesStatus !== 'cancelled')
  // A match opened from its own page can be further away.
  if (asked && !open.some((m) => m.id === asked)) open.push(await matchesApi.get(asked, signal))
  return open
}

export default function GatePage() {
  const { t } = useText()
  useTitle(t.gate.title)
  const filters = useFilters()
  const asked = filters.get('match')
  const matches = useQuery(`gate:${asked ?? ''}`, (signal) => loadMatches(asked, signal), { keep: true })
  const list = matches.data
  const match = list?.find((m) => m.id === asked) ?? (list && nearest(list, serverNow()))
  return (
    <Page title={t.gate.title}>
      {!list && matches.error !== null && <LoadError error={matches.error} onRetry={matches.reload} />}
      {!list && matches.error === null && <SkeletonRows rows={4} />}
      {list && !match && <Empty icon="gate" title={t.gate.noMatches} text={t.gate.noMatchesHint} />}
      {list && match && <Desk key={match.id} match={match} matches={list} onMatch={(id) => filters.set({ match: id })} />}
    </Page>
  )
}

type Check = { key: number; code: string; at: string; answer: CheckInResult }

function Desk({ match, matches, onMatch }: { match: PanelMatch; matches: PanelMatch[]; onMatch: (id: string) => void }) {
  const { t, of, join, fill, number, instant } = useText()
  const zone = match.stadium.timeZone
  const touch = useMedia('(pointer: coarse)')
  const input = useRef<HTMLInputElement>(null)
  const [code, setCode] = useState('')
  const [missing, setMissing] = useState(false)
  const [checks, setChecks] = useState<Check[]>([])
  const [canScan, setCanScan] = useState(false)
  const [scanning, setScanning] = useState(false)
  const stats = useQuery(match.id, (signal) => gateApi.stats(match.id, signal))
  const check = useAction((wanted: string) => gateApi.checkIn({ code: wanted, matchId: match.id }))
  const { reload } = stats
  const latest = checks[0]
  const verdict = useRef<HTMLDivElement>(null)

  // On a phone the answer can land under the fold, or behind the bottom bar.
  useEffect(() => {
    if (latest) verdict.current?.scrollIntoView({ block: 'nearest' })
  }, [latest])

  useEffect(() => {
    const timer = setInterval(reload, STATS_EVERY)
    return () => clearInterval(timer)
  }, [reload])
  useEffect(() => {
    let alive = true
    void createDetector().then((detector) => alive && setCanScan(detector !== null))
    return () => {
      alive = false
    }
  }, [])

  async function submit(text: string) {
    const wanted = normalizeCode(text)
    setMissing(!wanted)
    if (!wanted) return input.current?.focus()
    const answer = await check.start(wanted)
    if (!answer) return
    setChecks((before) => [{ key: (before[0]?.key ?? 0) + 1, code: wanted, at: isoSeconds(serverNow()), answer }, ...before].slice(0, RECENT))
    navigator.vibrate?.(answer.result === 'admitted' ? 60 : [120, 80, 120])
    reload()
    // An unknown code is probably mistyped, so it stays to be corrected.
    if (answer.result === 'invalid') input.current?.select()
    else setCode('')
    // The keyboard of a phone would cover the answer; a hardware scanner needs the field focused.
    if (touch) input.current?.blur()
    else input.current?.focus()
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <div className="grid gap-4">
        <SelectField label={t.gate.match} value={match.id} onChange={(e) => onMatch(e.target.value)}>
          {matches.map((m) => (
            <option key={m.id} value={m.id}>
              {join(of(matchTitle(m)), instant(m.kickoffAt, m.stadium.timeZone, 'dayMonth'), instant(m.kickoffAt, m.stadium.timeZone, 'time'))}
            </option>
          ))}
        </SelectField>

        <div className="rounded-xl border border-line bg-surface px-4 py-3">
          <p className="flex flex-wrap items-baseline gap-x-2" data-admitted={stats.data?.admitted}>
            <span className="text-2xl font-semibold tabular">{stats.data ? number(stats.data.admitted) : '…'}</span>
            <span>{t.gate.admitted}</span>
            <span className="text-ink-2">{stats.data && fill(t.gate.ofTotal, { total: number(stats.data.total) })}</span>
          </p>
          <Meter className="mt-2" value={stats.data?.admitted ?? 0} total={stats.data?.total ?? 1} />
        </div>

        <form
          noValidate
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            void submit(code)
          }}
        >
          <TextField
            ref={input}
            label={t.gate.code}
            hint={t.gate.codeHint}
            error={missing ? t.form.required : null}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            dir="ltr"
            inputClassName="min-h-14 text-xl uppercase tracking-wide"
            autoFocus={!touch}
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            maxLength={400}
          />
          <div className="flex gap-2">
            <Button type="submit" variant="primary" icon="check" busy={check.busy} className="min-h-12 flex-1 text-base">
              {t.gate.submit}
            </Button>
            {canScan && (
              <Button icon={scanning ? 'close' : 'camera'} className="min-h-12 flex-1" onClick={() => setScanning(!scanning)}>
                {scanning ? t.gate.stopScan : t.gate.scan}
              </Button>
            )}
          </div>
        </form>
        {check.error !== null && !check.busy && <ActionError error={check.error} />}
        {scanning && <Scanner onCode={(found) => void submit(found)} />}
      </div>

      <div className="grid gap-4">
        <div ref={verdict} role="status" aria-live="assertive" className="scroll-mt-20 scroll-mb-24 lg:scroll-mb-6">
          {latest ? (
            <Verdict key={latest.key} answer={latest.answer} code={latest.code} zone={zone} />
          ) : (
            <div className="grid min-h-56 content-center justify-items-center gap-2 rounded-2xl border-2 border-dashed border-line-strong px-5 py-8 text-center text-ink-2 lg:min-h-80">
              <Icon name="gate" className="size-10 text-muted" />
              <p className="text-lg">{t.gate.ready}</p>
            </div>
          )}
        </div>
        {checks.length > 1 && (
          <section>
            <h2 className="mb-2 font-semibold">{t.gate.recent}</h2>
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {checks.map((c) => (
                <li key={c.key} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2.5">
                  <Icon name={looks[c.answer.result].icon} className={`size-5 ${looks[c.answer.result].ink}`} />
                  <span className="font-medium">{t.gate.results[c.answer.result].title}</span>
                  <span className="code max-w-40 truncate text-sm text-ink-2">{c.answer.ticket?.code ?? c.code}</span>
                  <span className="ms-auto text-sm text-ink-2 tabular">{instant(c.at, zone, 'time')}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  )
}
