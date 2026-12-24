import { groupsOf, LIMITS, type StadiumDesign } from '@maq3ad/seatmap/design'
import { Button, IconButton } from '../../../components/ui/Button'
import { Segmented } from '../../../components/ui/Field'
import { seatsIn, type BuilderAction, type Plan } from '../builder'
import { useStadiumText } from '../useStadiumText'
import { NumberField } from './NumberField'

type Tier = StadiumDesign['tiers'][number]

export function SizeStep({ design, plan, dispatch }: { design: StadiumDesign; plan: Plan; dispatch: (action: BuilderAction) => void }) {
  const { s, count, fill } = useStadiumText()
  const text = s.builder.size
  const change = (next: Partial<StadiumDesign>) => dispatch({ type: 'design', design: { ...design, ...next } })
  const changeTier = (index: number, next: Partial<Tier>) =>
    change({ tiers: design.tiers.map((tier, i) => (i === index ? { ...tier, ...next } : tier)) })
  const seatsOf = (tier: number) =>
    plan.blocks.reduce((sum, b) => (b.tier === tier ? sum + seatsIn(b.rows) : sum), 0)
  const groups = groupsOf(design)
  const last = design.tiers.length - 1

  return (
    <div className="grid grid-cols-1 gap-4">
      <section className="grid grid-cols-1 gap-4 rounded-xl border border-line bg-surface p-4 sm:p-5">
        {design.template === 'rectangle' && (
          <div>
            <p className="mb-1 text-sm font-medium text-ink-2">{text.corners}</p>
            <Segmented
              label={text.corners}
              className="w-full"
              value={design.corners ?? 'open'}
              onChange={(corners) => change({ corners })}
              options={[
                { value: 'open', label: text.open },
                { value: 'closed', label: text.closed },
              ]}
            />
          </div>
        )}
        {design.template === 'horseshoe' && (
          <NumberField
            label={text.opening}
            value={design.opening ?? LIMITS.opening.min}
            min={LIMITS.opening.min}
            max={LIMITS.opening.max}
            step={5}
            onChange={(opening) => change({ opening })}
          />
        )}
        <NumberField
          label={text.gap}
          value={design.gap}
          min={LIMITS.gap.min}
          max={LIMITS.gap.max}
          // The ring of a stadium that came with the application has measures of its own; the gap replaces them.
          onChange={(gap) => change({ gap, axes: undefined })}
        />
      </section>

      {design.tiers.map((tier, i) => (
        <section key={i} aria-labelledby={`tier-${i}`} className="rounded-xl border border-line bg-surface p-4 sm:p-5">
          <div className="mb-3 flex min-h-11 flex-wrap items-center gap-x-3">
            <h3 id={`tier-${i}`} className="font-semibold">
              {s.tiers[i]}
            </h3>
            <span className="tabular text-sm text-ink-2">{count(seatsOf(i + 1), s.seats)}</span>
            {/* Only the highest one: the tiers above another stand on it. */}
            {i === last && last > 0 && (
              <IconButton
                icon="trash"
                label={fill(text.removeTier, { tier: s.tiers[i] })}
                className="ms-auto"
                onClick={() => change({ tiers: design.tiers.slice(0, -1) })}
              />
            )}
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] items-end gap-4">
            <NumberField
              label={text.rows}
              value={tier.rows}
              min={LIMITS.rows.min}
              max={LIMITS.rows.max}
              onChange={(rows) => changeTier(i, { rows })}
            />
            {groups.map((group) => (
              <NumberField
                key={group}
                label={text.blocks[group]}
                value={tier.blocks[group] ?? 0}
                // An upper tier may leave out some of the stands; the first one carries them all.
                min={i === 0 || groups.length === 1 ? 1 : 0}
                max={LIMITS.blocks.max}
                onChange={(blocks) => changeTier(i, { blocks: { ...tier.blocks, [group]: blocks } })}
              />
            ))}
          </div>
        </section>
      ))}
      {design.tiers.length < LIMITS.tiers.max && (
        <Button
          icon="plus"
          className="justify-self-start"
          onClick={() => change({ tiers: [...design.tiers, { rows: design.tiers[last].rows, blocks: design.tiers[last].blocks }] })}
        >
          {text.addTier}
        </Button>
      )}
    </div>
  )
}
