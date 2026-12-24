import { useState } from 'react'
import { ReasonField } from '../../../components/ReasonField'
import { Button } from '../../../components/ui/Button'
import { Dialog } from '../../../components/ui/Dialog'
import { SelectField, TextField } from '../../../components/ui/Field'
import { ActionError, Note, SkeletonRows } from '../../../components/ui/States'
import { toast } from '../../../components/ui/toast'
import { isApiError } from '../../../lib/api'
import { serverNow } from '../../../lib/clock'
import type { Localized } from '../../../lib/contract'
import { parseMoney } from '../../../lib/format'
import { useText } from '../../../lib/prefs'
import { DEFAULT_ZONE, HOUR, isDateKey, isoSeconds, localDate, localMinutes, parseTime, timeText, toInstant } from '../../../lib/time'
import { useAction } from '../../../lib/useAction'
import { useQuery } from '../../../lib/useQuery'
import { stadiumsApi } from '../../stadiums/api'
import { matchesApi, type MatchChanges, type PanelMatch } from '../api'

/** A date and a time as typed, in the stadium's time zone. */
type When = { date: string; time: string }

const whenOf = (iso: string, zone: string): When => {
  const at = Date.parse(iso)
  return { date: localDate(at, zone), time: timeText(localMinutes(at, zone)) }
}
const instantOf = (when: When, zone: string): number | null =>
  isDateKey(when.date) && /^\d{2}:\d{2}$/.test(when.time) ? toInstant(when.date, parseTime(when.time), zone) : null

const MATCH_LENGTH = 2 * HOUR

/** A seat category to price; one that was never priced has no price yet. */
type Priced = { id: number; name: Localized; priceMinor?: number }

/** Creates a match, or changes the date, sales window and prices of one. */
export function MatchForm({
  match,
  onClose,
  onSaved,
  onConflict,
}: {
  match?: PanelMatch
  onClose: () => void
  onSaved: (match: PanelMatch) => void
  onConflict?: () => void
}) {
  const { t, of } = useText()
  const setup = useQuery(match ? null : 'match-setup', async (signal) => {
    const [teams, competitions, stadiums] = await Promise.all([
      matchesApi.teams(signal),
      matchesApi.competitions(signal),
      stadiumsApi.list(signal),
    ])
    // A stadium that is switched off takes no new matches.
    return { teams, competitions, stadiums: stadiums.filter((s) => s.active) }
  })

  const [competitionId, setCompetition] = useState('')
  const [homeTeamId, setHome] = useState('')
  const [awayTeamId, setAway] = useState('')
  const [stadiumChoice, setStadium] = useState('')
  // With several to choose from nothing is chosen for them: a match in the wrong stadium sells the wrong seats.
  const open = setup.data?.stadiums ?? []
  const stadium = open.find((s) => s.id === stadiumChoice) ?? (open.length === 1 ? open[0] : undefined)
  const zone = match?.stadium.timeZone ?? stadium?.timeZone ?? DEFAULT_ZONE
  const categories: Priced[] = match?.categories ?? stadium?.categories ?? []
  const [roundAr, setRoundAr] = useState('')
  const [roundEn, setRoundEn] = useState('')
  const [kickoff, setKickoff] = useState<When>(match ? whenOf(match.kickoffAt, zone) : { date: '', time: '20:00' })
  const [opens, setOpens] = useState<When>(whenOf(match?.salesOpenAt ?? isoSeconds(serverNow()), zone))
  const [typedClose, setTypedClose] = useState<When | null>(null)
  const [prices, setPrices] = useState<Record<number, string>>({})
  const [reason, setReason] = useState('')
  const [checked, setChecked] = useState(false)

  const stadiumId = stadium?.id ?? ''
  const kickoffAt = instantOf(kickoff, zone)
  const opensAt = instantOf(opens, zone)
  // Until another time is typed the server decides: an hour before a new match, and along with one that moves.
  const usualClose = match
    ? Date.parse(match.salesCloseAt) + (kickoffAt === null ? 0 : kickoffAt - Date.parse(match.kickoffAt))
    : kickoffAt
  const closeTyped = typedClose !== null && (match !== undefined || !!typedClose.date || !!typedClose.time)
  const closesAt = closeTyped ? instantOf(typedClose, zone) : usualClose
  const closes = typedClose ?? (match && usualClose !== null ? whenOf(isoSeconds(usualClose), zone) : { date: '', time: '' })
  const priceText = (c: Priced) => prices[c.id] ?? (c.priceMinor === undefined ? '' : String(c.priceMinor / 100))
  const priceOf = (c: Priced) => parseMoney(priceText(c)) || null

  const moved = match !== undefined && kickoffAt !== null && kickoffAt !== Date.parse(match.kickoffAt)
  const need = (value: string) => (checked && !value ? t.form.required : null)
  const kickoffError = checked && (kickoffAt === null ? t.form.required : (!match || moved) && kickoffAt <= serverNow() ? t.matches.form.past : null)
  // A missing kick-off is said under the kick-off alone, not as a sales window that is wrong.
  const opensError =
    checked &&
    (opensAt === null
      ? t.form.required
      : closesAt !== null && (opensAt >= closesAt || (kickoffAt !== null && closesAt > kickoffAt + MATCH_LENGTH))
        ? t.matches.form.window
        : null)
  const closesError = checked && closeTyped && closesAt === null ? t.form.required : null
  const sameTeam = !!homeTeamId && homeTeamId === awayTeamId
  const halfRound = !!roundAr.trim() !== !!roundEn.trim()
  const valid =
    kickoffAt !== null &&
    opensAt !== null &&
    closesAt !== null &&
    opensAt < closesAt &&
    closesAt <= kickoffAt + MATCH_LENGTH &&
    categories.length > 0 &&
    categories.every((c) => priceOf(c) !== null) &&
    (match
      ? !moved || (kickoffAt > serverNow() && !!reason.trim())
      : kickoffAt > serverNow() && !!competitionId && !!homeTeamId && !!awayTeamId && !sameTeam && !halfRound && !!stadiumId)

  const save = useAction(
    () => {
      const iso = (at: number | null) => isoSeconds(at ?? 0)
      const priced = categories.map((c) => ({ categoryId: c.id, priceMinor: priceOf(c) ?? 0 }))
      if (!match) {
        return matchesApi.create({
          competitionId,
          homeTeamId,
          awayTeamId,
          stadiumId,
          round: roundAr.trim() ? { ar: roundAr.trim(), en: roundEn.trim() } : undefined,
          kickoffAt: iso(kickoffAt),
          salesOpenAt: iso(opensAt),
          salesCloseAt: closeTyped ? iso(closesAt) : undefined,
          prices: priced,
        })
      }
      const changes: MatchChanges = { version: match.version }
      if (moved) {
        changes.kickoffAt = iso(kickoffAt)
        changes.reason = reason.trim()
      }
      if (opensAt !== Date.parse(match.salesOpenAt)) changes.salesOpenAt = iso(opensAt)
      if (closeTyped && closesAt !== Date.parse(match.salesCloseAt)) changes.salesCloseAt = iso(closesAt)
      const changed = priced.filter((p, i) => p.priceMinor !== categories[i].priceMinor)
      if (changed.length > 0) changes.prices = changed
      return Object.keys(changes).length === 1 ? Promise.resolve(match) : matchesApi.update(match.id, changes)
    },
    (error) => {
      if (isApiError(error, 'version_conflict')) onConflict?.()
    },
  )

  async function submit() {
    setChecked(true)
    if (!valid) return
    const saved = await save.start()
    if (!saved) return
    toast(match ? t.matches.form.saved : t.matches.form.created)
    onSaved(saved)
  }

  const whenFields = (label: string, value: When, set: (when: When) => void, error: string | null | false, hint?: string) => (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-sm font-medium text-ink-2">
        {label}
        {hint && <span className="font-normal text-muted"> ({t.form.optional})</span>}
      </legend>
      <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-2">
        <input
          type="date"
          aria-label={`${label}: ${t.matches.form.kickoffDate}`}
          aria-invalid={error ? true : undefined}
          value={value.date}
          onChange={(e) => set({ ...value, date: e.target.value })}
          className="min-h-11 min-w-0 rounded-lg border border-line-strong/70 bg-surface px-3 aria-invalid:border-bad"
        />
        <input
          type="time"
          aria-label={`${label}: ${t.matches.form.kickoffTime}`}
          aria-invalid={error ? true : undefined}
          value={value.time}
          onChange={(e) => set({ ...value, time: e.target.value })}
          className="min-h-11 min-w-0 rounded-lg border border-line-strong/70 bg-surface px-3 aria-invalid:border-bad"
        />
      </div>
      {error ? <p className="mt-1 text-sm text-bad">{error}</p> : hint && <p className="mt-1 text-sm text-muted">{hint}</p>}
    </fieldset>
  )
  const options = (items: { id: string; name: { ar: string; en: string } }[]) => (
    <>
      <option value="">{t.matches.form.choose}</option>
      {items.map((item) => (
        <option key={item.id} value={item.id}>
          {of(item.name)}
        </option>
      ))}
    </>
  )

  return (
    <Dialog
      wide
      title={match ? t.matches.form.editTitle : t.matches.form.createTitle}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Button onClick={onClose}>{t.actions.cancel}</Button>
          <Button type="submit" variant="primary" busy={save.busy} disabled={!match && !setup.data}>
            {match ? t.actions.save : t.matches.form.createSubmit}
          </Button>
        </>
      }
    >
      {!match && !setup.data ? (
        setup.error ? (
          <ActionError error={setup.error} />
        ) : (
          <SkeletonRows rows={6} />
        )
      ) : (
        <div className="grid gap-5">
          {setup.data && (
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField label={t.matches.form.home} value={homeTeamId} onChange={(e) => setHome(e.target.value)} error={need(homeTeamId)}>
                {options(setup.data.teams)}
              </SelectField>
              <SelectField
                label={t.matches.form.away}
                value={awayTeamId}
                onChange={(e) => setAway(e.target.value)}
                error={sameTeam ? t.matches.form.sameTeam : need(awayTeamId)}
              >
                {options(setup.data.teams)}
              </SelectField>
              <SelectField
                label={t.matches.form.competition}
                value={competitionId}
                onChange={(e) => setCompetition(e.target.value)}
                error={need(competitionId)}
              >
                {options(setup.data.competitions)}
              </SelectField>
              <SelectField
                label={t.matches.form.stadium}
                value={stadiumId}
                onChange={(e) => {
                  setStadium(e.target.value)
                  // Prices are kept by the number of a category, and the same number means other seats elsewhere.
                  setPrices({})
                }}
                error={open.length === 0 ? t.matches.form.noStadium : need(stadiumId)}
              >
                {options(open)}
              </SelectField>
              <TextField
                label={`${t.matches.form.round} ${t.matches.form.roundAr}`}
                optional
                dir="rtl"
                maxLength={60}
                value={roundAr}
                onChange={(e) => setRoundAr(e.target.value)}
                error={checked && halfRound ? t.matches.form.bothLanguages : null}
              />
              <TextField
                label={`${t.matches.form.round} ${t.matches.form.roundEn}`}
                optional
                dir="ltr"
                maxLength={60}
                value={roundEn}
                onChange={(e) => setRoundEn(e.target.value)}
              />
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2 sm:max-w-[calc(50%-0.5rem)]">
              {whenFields(t.orders.panel.kickoff, kickoff, setKickoff, kickoffError)}
            </div>
            {whenFields(t.matches.form.salesOpen, opens, setOpens, opensError)}
            {whenFields(t.matches.form.salesClose, closes, setTypedClose, closesError, match ? undefined : t.matches.form.salesCloseHint)}
          </div>

          {moved && (
            <div className="grid gap-3 rounded-xl border border-line p-4">
              <Note tone="warn" icon="warning">
                {t.matches.form.rescheduleNote}
              </Note>
              <ReasonField
                value={reason}
                onChange={setReason}
                suggestions={t.matches.cancel.reasons}
                error={checked && !reason.trim() ? t.form.reasonRequired : null}
              />
            </div>
          )}

          <fieldset>
            <legend className="font-semibold">{t.matches.form.prices}</legend>
            <p className="mb-3 text-sm text-muted">{categories.length > 0 ? t.matches.form.pricesHint : t.matches.form.pricesLater}</p>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {categories.map((c) => (
                <TextField
                  key={c.id}
                  label={of(c.name)}
                  inputMode="decimal"
                  autoComplete="off"
                  value={priceText(c)}
                  onChange={(e) => setPrices({ ...prices, [c.id]: e.target.value })}
                  error={checked && priceOf(c) === null ? t.form.invalidMoney : null}
                />
              ))}
            </div>
          </fieldset>
          {save.error !== null && !save.busy && <ActionError error={save.error} />}
        </div>
      )}
    </Dialog>
  )
}
