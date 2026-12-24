import type { ReactNode } from 'react'

/** Part of a whole, with an optional second part that is not settled yet. */
export function Meter({ value, extra = 0, total, className = '' }: { value: number; extra?: number; total: number; className?: string }) {
  const share = (n: number) => `${total > 0 ? Math.min(100, (n / total) * 100) : 0}%`
  return (
    <span aria-hidden="true" className={`flex h-2 gap-0.5 overflow-hidden rounded-full bg-line ${className}`}>
      <span className="h-full rounded-full bg-(--chart)" style={{ width: share(value) }} />
      {extra > 0 && <span className="h-full rounded-full bg-(--held-edge)" style={{ width: share(extra) }} />}
    </span>
  )
}

/**
 * The figures of a period. On phones they stand two in a line, or one where larger text leaves
 * no room for two; an amount is long and always takes a whole line.
 */
export function Stats({ children }: { children: ReactNode }) {
  return (
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,6.5rem),1fr))] gap-x-6 gap-y-5 md:flex md:flex-wrap md:gap-x-12">
      {children}
    </dl>
  )
}

export function Stat({ label, value, hint, wide }: { label: string; value: ReactNode; hint?: string; wide?: boolean }) {
  return (
    <div className={`min-w-0 ${wide ? 'max-md:col-span-full' : ''}`}>
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd>
        <span className="block text-2xl leading-tight font-semibold whitespace-nowrap">{value}</span>
        {hint && <span className="text-sm text-muted">{hint}</span>}
      </dd>
    </div>
  )
}
