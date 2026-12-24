import { defaultDesign, planStadium } from '@maq3ad/seatmap/design'
import { useId, useMemo } from 'react'
import { Note } from '../../../components/ui/States'
import { templates, type BuilderAction, type BuilderState } from '../builder'
import { useStadiumText } from '../useStadiumText'
import { StadiumPlan } from './StadiumPlan'

export function TemplateStep({ state, dispatch }: { state: BuilderState; dispatch: (action: BuilderAction) => void }) {
  const { s } = useStadiumText()
  const name = useId()
  const maps = useMemo(() => templates.map((template) => ({ template, map: planStadium(defaultDesign(template)).map })), [])
  return (
    <div className="grid grid-cols-1 gap-4">
      {state.touched && (
        <Note tone="warn" icon="warning">
          {s.builder.template.restart}
        </Note>
      )}
      <div role="radiogroup" aria-label={s.builder.template.title} className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:gap-4 lg:grid-cols-3">
        {maps.map(({ template, map }) => {
          const [title, text] = s.builder.templates[template]
          return (
            <label
              key={template}
              className="relative flex items-center gap-4 rounded-xl border border-line bg-surface p-4 transition-colors hover:border-line-strong has-checked:border-accent has-checked:bg-accent-soft/40 has-checked:ring-1 has-checked:ring-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent sm:flex-col sm:items-stretch"
            >
              <input
                type="radio"
                name={name}
                className="sr-only"
                checked={state.design.template === template}
                onChange={() => dispatch({ type: 'template', template })}
              />
              <span className="flex w-[min(7rem,30vw)] flex-none items-center sm:h-36 sm:w-auto sm:justify-center">
                <StadiumPlan map={map} className="sm:h-full" />
              </span>
              <span className="min-w-0">
                <span className="block font-semibold">{title}</span>
                <span className="text-sm text-ink-2">{text}</span>
              </span>
            </label>
          )
        })}
      </div>
    </div>
  )
}
