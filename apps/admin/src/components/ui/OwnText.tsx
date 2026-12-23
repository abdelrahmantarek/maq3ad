import { usePrefs } from '../../lib/prefs'

/** Text people typed, in the direction of its own language, cut at its end and aligned with the page. */
export function OwnText({ children, className = '' }: { children: string; className?: string }) {
  const { lang } = usePrefs()
  return (
    <span dir="auto" className={`block truncate ${lang === 'ar' ? 'text-right' : 'text-left'} ${className}`}>
      {children}
    </span>
  )
}
