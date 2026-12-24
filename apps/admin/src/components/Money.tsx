import { useText } from '../lib/prefs'

/** The sign of the Saudi riyal, from Lucide (see THIRD-PARTY-NOTICES.md). As tall as the digits beside it. */
function RiyalSign() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="me-[0.15em] inline-block size-[0.9em] align-[-0.125em]"
    >
      <path d="m20 19.5-5.5 1.2" />
      <path d="M14.5 4v11.22a1 1 0 0 0 1.242.97L20 15.2" />
      <path d="m2.978 19.351 5.549-1.363A2 2 0 0 0 10 16V2" />
      <path d="M20 10 4 13.5" />
    </svg>
  )
}

/**
 * An amount on screen. The sign stands on the left of the number in both languages, so the two are
 * an island of their own. Where only text fits, such as a label or an axis, `money()` writes it out.
 */
export function Money({ minor, compact = false, className = '' }: { minor: number; compact?: boolean; className?: string }) {
  const { t, amount, amountCompact } = useText()
  return (
    // Positioned, so that the hidden name of the currency scrolls with its number.
    <span dir="ltr" className={`relative whitespace-nowrap tabular ${className}`}>
      <RiyalSign />
      <bdi>{compact ? amountCompact(minor) : amount(minor)}</bdi>
      <span className="sr-only"> {t.money.currency}</span>
    </span>
  )
}
