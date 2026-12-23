import { useNow } from '../lib/clock'
import { useText } from '../lib/prefs'

/** Counts down to a deadline the server really enforces. */
export function Countdown({ until, template }: { until: string; template: string }) {
  const { fill, countdown } = useText()
  const now = useNow(1000)
  return <span className="tabular">{fill(template, { time: countdown(Date.parse(until) - now) })}</span>
}
