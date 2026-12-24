import { Fact, Facts, Note } from '../../../components/ui/States'
import { seatsIn, type BuilderAction, type BuilderState, type Plan, type Tally, type Uses } from '../builder'
import { useStadiumText } from '../useStadiumText'
import { CapacityBar } from './CapacityBar'
import { NameFields } from './NameFields'

export function PreviewStep({
  state,
  plan,
  uses,
  sums,
  editing,
  checked,
  dispatch,
}: {
  state: BuilderState
  plan: Plan
  uses: Uses
  sums: Map<number, Tally>
  /** The layout of a stadium that exists; its name is changed on its own page. */
  editing: boolean
  checked: boolean
  dispatch: (action: BuilderAction) => void
}) {
  const { s, number, count } = useStadiumText()
  const text = s.builder.preview
  const closed = sums.get(0)?.seats ?? 0
  const away = plan.blocks.reduce((sum, b) => (uses.get(b.label)?.away ? sum + seatsIn(b.rows) : sum), 0)
  return (
    <div className="grid grid-cols-1 gap-4">
      {editing && (
        <Note icon="stadium">{text.keepNote}</Note>
      )}
      {!editing && (
        <section className="rounded-xl border border-line bg-surface p-4 sm:p-5">
          <h3 className="mb-3 font-semibold">{text.names}</h3>
          <p className="mb-4 text-sm text-ink-2">{s.details.hint}</p>
          <NameFields value={{ name: state.name, city: state.city }} onChange={(names) => dispatch({ type: 'names', names })} checked={checked} />
        </section>
      )}
      <section className="grid grid-cols-1 gap-5 rounded-xl border border-line bg-surface p-4 sm:p-5">
        <h3 className="font-semibold">{text.summary}</h3>
        <Facts>
          <Fact term={text.forSale}>{count(plan.seatCount - closed, s.seats)}</Fact>
          {closed > 0 && <Fact term={text.closed}>{count(closed, s.seats)}</Fact>}
          {away > 0 && <Fact term={text.away}>{count(away, s.seats)}</Fact>}
          <Fact term={text.tiers}>{number(plan.shape.tiers.length)}</Fact>
          <Fact term={text.blocks}>{number(plan.blocks.length)}</Fact>
        </Facts>
        <CapacityBar categories={state.categories} sums={sums} />
      </section>
    </div>
  )
}
