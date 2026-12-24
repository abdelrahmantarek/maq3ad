import { Button } from '../../../components/ui/Button'
import { CompactSelect, Switch } from '../../../components/ui/Field'
import { useText } from '../../../lib/prefs'
import { DAY_MINUTES, WEEK_ORDER } from '../../../lib/time'
import type { Day } from '../draft'
import { weekdayDate } from '../hoursText'
import { WHOLE_HOURS } from '../limits'

/** The opening hours of a week. A day may close after midnight. */
export function WeekHours({ days, onChange, error }: { days: Day[]; onChange: (days: Day[]) => void; error: string | null }) {
  const { t, fill, day, clock } = useText()
  const setDay = (weekday: number, value: Day) => onChange(days.map((d, i) => (i === weekday ? value : d)))
  const nameOf = (weekday: number) => day(weekdayDate(weekday), 'weekday')
  const firstOpen = WEEK_ORDER.find((w) => days[w])

  return (
    <fieldset>
      <legend className="font-semibold">{t.pitches.edit.hours}</legend>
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
                    {WHOLE_HOURS.map((minute) => (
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
                    {WHOLE_HOURS.slice(0, 23).map((step) => {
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
      {error && (
        <p data-problem className="mt-1 text-sm text-bad">
          {error}
        </p>
      )}
      {firstOpen !== undefined && (
        <Button small variant="quiet" icon="copy" className="mt-1" onClick={() => onChange(days.map(() => days[firstOpen]))}>
          {fill(t.pitches.edit.copyHours, { day: nameOf(firstOpen) })}
        </Button>
      )}
    </fieldset>
  )
}
