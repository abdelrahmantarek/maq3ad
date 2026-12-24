import { Button, IconButton } from '../../../components/ui/Button'
import { CompactSelect } from '../../../components/ui/Field'
import { useText } from '../../../lib/prefs'
import { DAY_MINUTES, parseTime, timeText, WEEK_ORDER } from '../../../lib/time'
import type { PeakRule } from '../api'
import { closingText } from '../draft'
import { ruleProblem } from '../hours'
import { weekdayDate } from '../hoursText'
import { WHOLE_HOURS } from '../limits'

/** When the peak price applies. */
export function PeakTimes({
  rules,
  onChange,
  checked,
  error,
}: {
  rules: PeakRule[]
  onChange: (rules: PeakRule[]) => void
  /** Whether to say what is wrong with each of them. */
  checked: boolean
  error: string | null
}) {
  const { t, fill, day, clock } = useText()
  const setRule = (index: number, value: PeakRule) => onChange(rules.map((r, i) => (i === index ? value : r)))

  return (
    <fieldset>
      <legend className="font-semibold">{t.pitches.edit.peak}</legend>
      <p className="text-sm text-muted">{rules.length === 0 ? t.pitches.edit.noRules : t.pitches.edit.peakHint}</p>
      <ul className="mt-2 grid gap-3">
        {rules.map((rule, index) => {
          const problem = checked ? ruleProblem(rule) : null
          return (
            <li key={index} className="grid gap-3 rounded-xl border border-line p-3">
              <div className="flex flex-wrap gap-x-1.5 gap-y-2" role="group" aria-label={t.pitches.edit.peak}>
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
                      className={`touch-area min-h-9 rounded-lg border px-2.5 text-sm ${
                        on ? 'border-accent bg-accent-soft font-medium text-accent-text' : 'border-line text-ink-2 hover:bg-raised'
                      }`}
                    >
                      {day(weekdayDate(weekday), 'weekday')}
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
                    {WHOLE_HOURS.map((minute) => (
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
                    {WHOLE_HOURS.map((minute) => minute + 60).map((minute) => (
                      <option key={minute} value={minute}>
                        {minute - parseTime(rule.from) === DAY_MINUTES
                          ? t.pitches.allDay
                          : minute <= parseTime(rule.from)
                            ? fill(t.pitches.edit.nextDay, { time: clock(minute) })
                            : clock(minute)}
                      </option>
                    ))}
                  </CompactSelect>
                </div>
                <IconButton icon="trash" label={t.pitches.edit.removeRule} onClick={() => onChange(rules.filter((_, i) => i !== index))} />
              </div>
              {problem && (
                <p data-problem className="text-sm text-bad">
                  {t.pitches.edit[problem]}
                </p>
              )}
            </li>
          )
        })}
      </ul>
      {error && (
        <p data-problem className="mt-2 text-sm text-bad">
          {error}
        </p>
      )}
      <Button small icon="plus" className="mt-3" onClick={() => onChange([...rules, { weekdays: [5], from: '17:00', to: '24:00' }])}>
        {t.pitches.edit.addRule}
      </Button>
    </fieldset>
  )
}
