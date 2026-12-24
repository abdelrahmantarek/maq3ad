import { useState } from 'react'
import { ConfirmDialog } from '../../../components/ConfirmDialog'
import { Button } from '../../../components/ui/Button'
import type { BuilderAction, BuilderState, Plan, Uses } from '../builder'
import { useStadiumText } from '../useStadiumText'
import { BlockList } from './BlockList'

/** The blocks by name, and the way back to the suggested categories. */
export function BlockStep({
  state,
  plan,
  uses,
  onPaint,
  dispatch,
}: {
  state: BuilderState
  plan: Plan
  uses: Uses
  onPaint: (labels: string[]) => void
  dispatch: (action: BuilderAction) => void
}) {
  const { s } = useStadiumText()
  const text = s.builder.categories
  const [asking, setAsking] = useState(false)
  return (
    <section className="grid grid-cols-1 gap-3">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{text.blocks}</h3>
        {state.touched && (
          <Button small icon="refresh" onClick={() => setAsking(true)}>
            {text.suggest}
          </Button>
        )}
      </div>
      <BlockList plan={plan} uses={uses} categories={state.categories} onPaint={onPaint} />
      {asking && (
        <ConfirmDialog
          title={text.suggest}
          text={text.suggestText}
          submit={text.suggestSubmit}
          busy={false}
          error={null}
          onClose={() => setAsking(false)}
          onSubmit={() => {
            dispatch({ type: 'suggest' })
            setAsking(false)
          }}
        />
      )}
    </section>
  )
}
