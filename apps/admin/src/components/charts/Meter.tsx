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

export function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd>
        <span className="block text-2xl leading-tight font-semibold">{value}</span>
        {hint && <span className="text-sm text-muted">{hint}</span>}
      </dd>
    </div>
  )
}
