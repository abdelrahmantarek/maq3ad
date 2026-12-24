import { useState, type KeyboardEvent } from 'react'
import { Button } from '../../../components/ui/Button'
import type { Category, Plan, Uses } from '../builder'
import { useStadiumText } from '../useStadiumText'
import { useUseText } from '../useUseText'

type Group = { tier: number; stand: string; blocks: string[] }

const groupBlocks = (plan: Plan): Group[] => {
  const groups: Group[] = []
  for (const { tier, stand, label } of plan.blocks) {
    const last = groups.at(-1)
    if (last?.tier === tier && last.stand === stand) last.blocks.push(label)
    else groups.push({ tier, stand, blocks: [label] })
  }
  return groups
}

/**
 * Every block as a button, by tier and stand. Each stand is one stop of the Tab key; the arrows
 * move inside it, or a big stadium would need hundreds of presses to get past.
 */
export function BlockList({
  plan,
  uses,
  categories,
  onPaint,
}: {
  plan: Plan
  uses: Uses
  categories: Category[]
  onPaint: (labels: string[]) => void
}) {
  const { s, fill } = useStadiumText()
  const groups = groupBlocks(plan)
  const tiers = [...new Set(groups.map((g) => g.tier))]
  const text = s.builder.categories
  return (
    <div className="grid grid-cols-1 gap-4">
      {tiers.map((tier) => {
        const stands = groups.filter((g) => g.tier === tier)
        const name = s.tiers[tier - 1]
        return (
          <section key={tier} aria-label={name} className="rounded-xl border border-line bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-semibold">{name}</h4>
              <Button
                small
                aria-label={fill(text.fillTier, { tier: name })}
                onClick={() => onPaint(stands.flatMap((g) => g.blocks))}
              >
                {text.wholeTier}
              </Button>
            </div>
            {stands.map((group) => (
              <div key={group.stand} className="mt-3 border-t border-line pt-3">
                {stands.length > 1 && (
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm text-ink-2">{s.stands[group.stand]}</p>
                    <Button
                      small
                      variant="quiet"
                      aria-label={fill(text.fillStand, { stand: s.stands[group.stand], tier: name })}
                      onClick={() => onPaint(group.blocks)}
                    >
                      {text.wholeStand}
                    </Button>
                  </div>
                )}
                <Blocks group={group} label={`${name}: ${s.stands[group.stand]}`} uses={uses} categories={categories} onPaint={onPaint} />
              </div>
            ))}
          </section>
        )
      })}
    </div>
  )
}

function Blocks({
  group,
  label,
  uses,
  categories,
  onPaint,
}: {
  group: Group
  label: string
  uses: Uses
  categories: Category[]
  onPaint: (labels: string[]) => void
}) {
  const { s, lang, digits, fill } = useStadiumText()
  const inWords = useUseText(categories)
  const [current, setCurrent] = useState(0)
  const at = Math.min(current, group.blocks.length - 1)

  function move(event: KeyboardEvent<HTMLDivElement>) {
    const forward = lang === 'ar' ? 'ArrowLeft' : 'ArrowRight'
    const back = lang === 'ar' ? 'ArrowRight' : 'ArrowLeft'
    const last = group.blocks.length - 1
    const next = { [forward]: at + 1, ArrowDown: at + 1, [back]: at - 1, ArrowUp: at - 1, Home: 0, End: last }[event.key]
    if (next === undefined) return
    event.preventDefault()
    const to = Math.min(last, Math.max(0, next))
    setCurrent(to)
    event.currentTarget.querySelectorAll<HTMLElement>('button')[to]?.focus()
  }

  return (
    <div role="group" aria-label={label} onKeyDown={move} className="grid grid-cols-[repeat(auto-fill,minmax(3.25rem,1fr))] gap-1.5">
      {group.blocks.map((block, i) => {
        const use = uses.get(block)
        const color = categories.find((c) => c.id === use?.category)?.color
        return (
          <button
            key={block}
            type="button"
            tabIndex={i === at ? 0 : -1}
            aria-label={fill(s.builder.categories.block, { label: digits(block), use: inWords(use) })}
            onFocus={() => setCurrent(i)}
            onClick={() => onPaint([block])}
            className={`relative grid min-h-11 content-center overflow-hidden rounded-lg border text-sm font-medium hover:border-ink ${
              use?.away ? 'border-2 border-dashed border-ink' : 'border-line-strong/70'
            }`}
          >
            <span className="tabular pb-1">{digits(block)}</span>
            <span aria-hidden="true" className={`absolute inset-x-0 bottom-0 h-2 ${color ? '' : 'stripes bg-sunken'}`} style={{ background: color }} />
          </button>
        )
      })}
    </div>
  )
}
