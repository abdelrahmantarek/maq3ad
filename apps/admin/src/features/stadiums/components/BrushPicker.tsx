import { useId } from 'react'
import type { Brush, Category } from '../builder'
import { useStadiumText } from '../useStadiumText'
import { Swatch } from './CapacityBar'
import { AwayMark } from './StadiumPlan'

const same = (a: Brush, b: Brush) => a.kind === b.kind && (a.kind !== 'category' || b.kind !== 'category' || a.id === b.id)

/** What the next press on a block does: a category, closing it, or giving it to visiting supporters. */
export function BrushPicker({ categories, brush, onChange }: { categories: Category[]; brush: Brush; onChange: (brush: Brush) => void }) {
  const { s, of } = useStadiumText()
  const name = useId()
  const choices: { brush: Brush; label: string; color?: string | null }[] = [
    ...categories.map((c, i) => ({ brush: { kind: 'category', id: c.id } as const, label: of(c.name).trim() || s.categoryNames[i], color: c.color })),
    { brush: { kind: 'closed' }, label: s.map.closed, color: null },
    { brush: { kind: 'away' }, label: s.map.away },
  ]
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-medium text-ink-2">{s.builder.categories.brush}</legend>
      {/* One line on a small screen, where it stays in sight above the list of blocks. */}
      <div className="flex gap-2 max-lg:-mx-3 max-lg:overflow-x-auto max-lg:px-3 max-lg:py-1 lg:flex-wrap">
        {choices.map((choice) => (
          <label
            key={choice.brush.kind === 'category' ? choice.brush.id : choice.brush.kind}
            // Positioned, or its hidden input would widen the page from inside the scrolled line.
            className="relative inline-flex min-h-11 max-w-full flex-none items-center gap-2 rounded-lg border border-line-strong/70 bg-surface px-3 text-sm font-medium transition-colors hover:bg-raised has-checked:border-accent has-checked:bg-accent-soft has-checked:text-accent-text has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
          >
            <input type="radio" name={name} className="sr-only" checked={same(brush, choice.brush)} onChange={() => onChange(choice.brush)} />
            {choice.color === undefined ? (
              <AwayMark />
            ) : (
              <Swatch color={choice.color} />
            )}
            <span className="min-w-0 break-words">{choice.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
