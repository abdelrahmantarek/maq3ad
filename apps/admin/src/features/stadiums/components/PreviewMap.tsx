import { useMemo, useState } from 'react'
import { Segmented } from '../../../components/ui/Field'
import { Note } from '../../../components/ui/States'
import { blocksOf, type Category, type Plan, type Uses } from '../builder'
import { useStadiumText } from '../useStadiumText'
import { Preview3d } from './Preview3d'
import { AwayKey, StadiumPlan } from './StadiumPlan'

/** The last look before saving: the map at once, the picture on request. Saving needs neither. */
export function PreviewMap({ plan, uses, categories, label }: { plan: Plan; uses: Uses; categories: Category[]; label: string }) {
  const { s } = useStadiumText()
  const text = s.builder.view
  const [view, setView] = useState<'map' | 'picture'>('map')
  const [failed, setFailed] = useState(false)
  const blocks = useMemo(() => blocksOf(plan, uses), [plan, uses])
  const picture = view === 'picture' && !failed
  return (
    <>
      <Segmented
        label={text.label}
        className="mb-3 w-full sm:w-auto"
        value={picture ? 'picture' : 'map'}
        onChange={(next) => {
          setFailed(false)
          setView(next)
        }}
        options={[
          { value: 'map', label: text.map },
          { value: 'picture', label: text.picture },
        ]}
      />
      {failed && (
        <div className="mb-3">
          <Note tone="warn" icon="warning">
            {text.failed}
          </Note>
        </div>
      )}
      {picture ? (
        <Preview3d shape={plan.shape} blocks={blocks} uses={uses} categories={categories} onFail={() => setFailed(true)} />
      ) : (
        <>
          <StadiumPlan map={plan.map} uses={uses} categories={categories} label={label} className="lg:max-h-[calc(100dvh-18rem)]" />
          <AwayKey uses={uses} />
        </>
      )}
    </>
  )
}
