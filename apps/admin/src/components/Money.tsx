import { useText } from '../lib/prefs'
import { RIYAL } from './ui/riyal'

/** As tall as the digits beside it. */
function RiyalSign({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`inline-block size-[0.9em] align-[-0.125em] ${className}`}
    >
      <path d={RIYAL} />
    </svg>
  )
}

/** The currency on its own, for the title of a chart whose numbers stand without it. */
export function Riyals() {
  const { t } = useText()
  return (
    <span className="relative">
      <RiyalSign />
      <span className="sr-only">{t.money.currency}</span>
    </span>
  )
}

/**
 * An amount on screen. The sign stands on the left of the number in both languages, so the two are
 * an island of their own. Where only text fits, such as a label, `money()` writes it out.
 */
export function Money({ minor, compact = false, className = '' }: { minor: number; compact?: boolean; className?: string }) {
  const { t, amount, amountCompact } = useText()
  return (
    // Positioned, so that the hidden name of the currency scrolls with its number.
    <span dir="ltr" className={`relative whitespace-nowrap tabular ${className}`}>
      <RiyalSign className="me-[0.3em]" />
      <bdi>{compact ? amountCompact(minor) : amount(minor)}</bdi>
      <span className="sr-only"> {t.money.currency}</span>
    </span>
  )
}
