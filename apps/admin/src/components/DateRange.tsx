import type { dateRangeOf } from '../lib/dateRange'
import { useText } from '../lib/prefs'
import { TextField } from './ui/Input'

/** The two days a list is limited to. Nothing lies between days in the wrong order, so the first one says so. */
export function DateRange({
  value: { from, to, reversed },
  onChange,
}: {
  value: ReturnType<typeof dateRangeOf>
  onChange: (change: { from: string } | { to: string }) => void
}) {
  const { t } = useText()
  return (
    <>
      <TextField
        label={t.form.from}
        type="date"
        max={to}
        value={from ?? ''}
        onChange={(e) => onChange({ from: e.target.value })}
        error={reversed ? t.form.datesReversed : null}
      />
      <TextField label={t.form.to} type="date" min={from} value={to ?? ''} onChange={(e) => onChange({ to: e.target.value })} />
    </>
  )
}
