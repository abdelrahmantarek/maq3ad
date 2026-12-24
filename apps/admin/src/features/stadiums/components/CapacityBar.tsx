import type { Category, Tally } from '../builder'
import { useStadiumText } from '../useStadiumText'

/** How the seats are shared by the categories, in the colours of the map. */
export function CapacityBar({ categories, sums }: { categories: Category[]; sums: Map<number, Tally> }) {
  const { s, of, number, percent } = useStadiumText()
  const total = [...sums.values()].reduce((sum, t) => sum + t.seats, 0)
  const rows = [
    ...categories.map((c, i) => ({ id: c.id, name: of(c.name).trim() || s.categoryNames[i], color: c.color, seats: sums.get(c.id)?.seats ?? 0 })),
    ...(sums.has(0) ? [{ id: 0, name: s.map.closed, color: null, seats: sums.get(0)!.seats }] : []),
  ]
  const share = (seats: number) => (total > 0 ? (seats / total) * 100 : 0)
  return (
    <div>
      <div aria-hidden="true" className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-line">
        {rows.map(
          (row) =>
            row.seats > 0 && (
              <span
                key={row.id}
                className={`h-full ${row.color ? '' : 'stripes bg-sunken'}`}
                style={{ width: `${share(row.seats)}%`, background: row.color ?? undefined }}
              />
            ),
        )}
      </div>
      <ul className="mt-3 grid gap-1.5">
        {rows.map((row) => (
          <li key={row.id} className="flex items-baseline gap-2">
            <Swatch color={row.color} className="translate-y-0.5" />
            <span className="min-w-0 flex-1 break-words">{row.name}</span>
            <span className="tabular font-medium">{number(row.seats)}</span>
            <span className="tabular w-11 text-end text-sm text-ink-2">{percent(share(row.seats))}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The colour of a category, or the hatching of a closed block. */
export function Swatch({ color, className = '' }: { color: string | null; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block size-4 flex-none rounded border border-line-strong/50 ${color ? '' : 'stripes bg-sunken'} ${className}`}
      style={{ background: color ?? undefined }}
    />
  )
}
