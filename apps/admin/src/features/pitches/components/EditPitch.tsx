import { useState } from 'react'
import { Button, IconButton } from '../../../components/ui/Button'
import { Dialog } from '../../../components/ui/Dialog'
import { CompactSelect, Switch, TextField } from '../../../components/ui/Field'
import { ActionError } from '../../../components/ui/States'
import { toast } from '../../../components/ui/toast'
import { isApiError } from '../../../lib/api'
import { parseMoney } from '../../../lib/format'
import { useText } from '../../../lib/prefs'
import { DAY_MINUTES, parseTime, timeText, WEEK_ORDER } from '../../../lib/time'
import { useAction } from '../../../lib/useAction'
import { pitchesApi, type OpeningHours, type PanelPitch, type PeakRule, type PitchChanges } from '../api'
import { spanOf } from '../hours'
import { weekdayDate } from '../hoursText'

type Day = { opens: number; closes: number } | null
const HOURS = Array.from({ length: 24 }, (_, i) => i * 60)
const inRiyals = (minor: number) => String(minor / 100)

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** The end of a day is written 24:00, times after it as the next day's. */
const closingText = (minutes: number) => timeText(minutes, minutes === DAY_MINUTES)

export function EditPitch({
  pitch,
  onClose,
  onSaved,
  onConflict,
}: {
  pitch: PanelPitch
  onClose: () => void
  onSaved: (pitch: PanelPitch) => void
  onConflict: () => void
}) {
  const { t, of, fill, day, clock, number } = useText()
  const [price, setPrice] = useState(inRiyals(pitch.offPeak.priceMinor))
  const [peakPrice, setPeakPrice] = useState(inRiyals(pitch.peak.priceMinor))
  const [active, setActive] = useState(pitch.active)
  const [days, setDays] = useState<Day[]>(() =>
    Array.from({ length: 7 }, (_, weekday) => {
      const open = pitch.openingHours.find((h) => h.weekday === weekday)
      return open ? spanOf(open) : null
    }),
  )
  const [rules, setRules] = useState<PeakRule[]>(pitch.peakRules)
  const [checked, setChecked] = useState(false)

  const priceMinor = parseMoney(price) || null
  const peakPriceMinor = parseMoney(peakPrice) || null
  const badRule = (rule: PeakRule) =>
    rule.weekdays.length === 0 ? t.pitches.edit.pickDays : parseTime(rule.from) === parseTime(rule.to) ? t.pitches.edit.sameTime : null
  const valid = priceMinor !== null && peakPriceMinor !== null && !rules.some(badRule)

  const openingHours: OpeningHours[] = days.flatMap((d, weekday) =>
    d ? [{ weekday, opens: timeText(d.opens), closes: closingText(d.closes) }] : [],
  )
  const changes: PitchChanges = { version: pitch.version }
  if (priceMinor !== null && priceMinor !== pitch.offPeak.priceMinor) changes.priceMinor = priceMinor
  if (peakPriceMinor !== null && peakPriceMinor !== pitch.peak.priceMinor) changes.peakPriceMinor = peakPriceMinor
  if (active !== pitch.active) changes.active = active
  if (!same(openingHours, [...pitch.openingHours].sort((a, b) => a.weekday - b.weekday))) changes.openingHours = openingHours
  if (!same(rules, pitch.peakRules)) changes.peakRules = rules

  const save = useAction(
    () => pitchesApi.update(pitch.id, changes),
    (error) => {
      if (isApiError(error, 'version_conflict')) {
        toast(t.errors.version_conflict, 'bad')
        onConflict()
      }
    },
  )

  async function submit() {
    setChecked(true)
    if (!valid) return
    if (Object.keys(changes).length === 1) return onClose()
    const saved = await save.start()
    if (!saved) return
    toast(fill(t.pitches.edit.done, { name: of(saved.name) }))
    onSaved(saved)
  }

  const setDay = (weekday: number, value: Day) => setDays(days.map((d, i) => (i === weekday ? value : d)))
  const setRule = (index: number, value: PeakRule) => setRules(rules.map((r, i) => (i === index ? value : r)))
  const nameOf = (weekday: number) => day(weekdayDate(weekday), 'weekday')
  const firstOpen = WEEK_ORDER.find((w) => days[w])
  const heading = 'font-semibold'

  return (
    <Dialog
      wide
      title={fill(t.pitches.edit.title, { name: of(pitch.name) })}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Button onClick={onClose}>{t.actions.cancel}</Button>
          <Button type="submit" variant="primary" busy={save.busy}>
            {t.actions.save}
          </Button>
        </>
      }
    >
      <div className="grid gap-6">
        <div>
          <Switch checked={active} onChange={setActive}>
            <span className="font-medium">{active ? t.pitches.active : t.pitches.inactive}</span>
          </Switch>
          <p className="text-sm text-muted">{t.pitches.edit.activeHint}</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t.pitches.edit.price}
            inputMode="decimal"
            autoComplete="off"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            error={checked && priceMinor === null ? t.form.invalidMoney : null}
            hint={fill(t.pitches.edit.priceHint, { fee: number(pitch.feeRatePercent) })}
          />
          <TextField
            label={t.pitches.edit.peakPrice}
            inputMode="decimal"
            autoComplete="off"
            value={peakPrice}
            onChange={(e) => setPeakPrice(e.target.value)}
            error={checked && peakPriceMinor === null ? t.form.invalidMoney : null}
          />
        </div>

        <fieldset>
          <legend className={heading}>{t.pitches.edit.hours}</legend>
          <ul className="mt-2 divide-y divide-line">
            {WEEK_ORDER.map((weekday) => {
              const hours = days[weekday]
              return (
                <li key={weekday} className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-1.5 sm:grid-cols-[11rem_1fr]">
                  <Switch checked={hours !== null} onChange={(on) => setDay(weekday, on ? { opens: 8 * 60, closes: DAY_MINUTES } : null)}>
                    {nameOf(weekday)}
                  </Switch>
                  {hours ? (
                    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-2">
                      <CompactSelect
                        label={`${nameOf(weekday)}: ${t.pitches.edit.opens}`}
                        value={hours.opens}
                        onChange={(e) => {
                          const opens = Number(e.target.value)
                          const closes = hours.closes > opens && hours.closes <= opens + DAY_MINUTES ? hours.closes : opens + 60
                          setDay(weekday, { opens, closes })
                        }}
                      >
                        {HOURS.map((minute) => (
                          <option key={minute} value={minute}>
                            {clock(minute)}
                          </option>
                        ))}
                      </CompactSelect>
                      <CompactSelect
                        label={`${nameOf(weekday)}: ${t.pitches.edit.closes}`}
                        value={hours.closes}
                        onChange={(e) => setDay(weekday, { ...hours, closes: Number(e.target.value) })}
                      >
                        {HOURS.slice(0, 23).map((step) => {
                          const minute = hours.opens + step + 60
                          return (
                            <option key={minute} value={minute}>
                              {minute > DAY_MINUTES ? fill(t.pitches.edit.nextDay, { time: clock(minute) }) : clock(minute)}
                            </option>
                          )
                        })}
                      </CompactSelect>
                    </div>
                  ) : (
                    <span className="text-muted">{t.pitches.closed}</span>
                  )}
                </li>
              )
            })}
          </ul>
          {firstOpen !== undefined && (
            <Button small variant="quiet" icon="copy" className="mt-1" onClick={() => setDays(days.map(() => days[firstOpen]))}>
              {fill(t.pitches.edit.copyHours, { day: nameOf(firstOpen) })}
            </Button>
          )}
        </fieldset>

        <fieldset>
          <legend className={heading}>{t.pitches.edit.peak}</legend>
          <p className="text-sm text-muted">{rules.length === 0 ? t.pitches.edit.noRules : t.pitches.edit.peakHint}</p>
          <ul className="mt-2 grid gap-3">
            {rules.map((rule, index) => {
              const problem = checked ? badRule(rule) : null
              return (
                <li key={index} className="grid gap-3 rounded-xl border border-line p-3">
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label={t.pitches.edit.peak}>
                    {WEEK_ORDER.map((weekday) => {
                      const on = rule.weekdays.includes(weekday)
                      return (
                        <button
                          key={weekday}
                          type="button"
                          aria-pressed={on}
                          onClick={() =>
                            setRule(index, {
                              ...rule,
                              weekdays: on ? rule.weekdays.filter((w) => w !== weekday) : [...rule.weekdays, weekday].sort((a, b) => a - b),
                            })
                          }
                          className={`min-h-9 rounded-lg border px-2.5 text-sm ${
                            on ? 'border-accent bg-accent-soft font-medium text-accent-text' : 'border-line text-ink-2 hover:bg-raised'
                          }`}
                        >
                          {nameOf(weekday)}
                        </button>
                      )
                    })}
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="grid min-w-0 flex-1 grid-cols-[repeat(auto-fit,minmax(min(100%,6.5rem),1fr))] gap-2">
                      <CompactSelect
                        label={t.calendar.block.from}
                        value={parseTime(rule.from)}
                        onChange={(e) => setRule(index, { ...rule, from: timeText(Number(e.target.value)) })}
                      >
                        {HOURS.map((minute) => (
                          <option key={minute} value={minute}>
                            {clock(minute)}
                          </option>
                        ))}
                      </CompactSelect>
                      <CompactSelect
                        label={t.calendar.block.to}
                        value={parseTime(rule.to) || DAY_MINUTES}
                        onChange={(e) => setRule(index, { ...rule, to: closingText(Number(e.target.value)) })}
                      >
                        {HOURS.map((minute) => minute + 60).map((minute) => (
                          <option key={minute} value={minute}>
                            {minute <= parseTime(rule.from) ? fill(t.pitches.edit.nextDay, { time: clock(minute) }) : clock(minute)}
                          </option>
                        ))}
                      </CompactSelect>
                    </div>
                    <IconButton icon="trash" label={t.pitches.edit.removeRule} onClick={() => setRules(rules.filter((_, i) => i !== index))} />
                  </div>
                  {problem && (
                    <p data-problem className="text-sm text-bad">
                      {problem}
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
          <Button
            small
            icon="plus"
            className="mt-3"
            onClick={() => setRules([...rules, { weekdays: [5], from: '17:00', to: '24:00' }])}
          >
            {t.pitches.edit.addRule}
          </Button>
        </fieldset>
        {save.error !== null && !save.busy && !isApiError(save.error, 'version_conflict') && <ActionError error={save.error} />}
      </div>
    </Dialog>
  )
}
