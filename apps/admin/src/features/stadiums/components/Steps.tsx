import { Link } from 'react-router'
import { Icon } from '../../../components/ui/Icon'
import { steps, type Step } from '../builder'
import { useStadiumText } from '../useStadiumText'

/** Where the person is, and a way back to any step. A narrow screen names the current one only. */
export function Steps({ step, open }: { step: Step; open: Step[] }) {
  const { s, number } = useStadiumText()
  const at = steps.indexOf(step)
  return (
    <nav aria-label={s.steps.label} className="mb-5">
      <ol className="flex flex-wrap items-center gap-1 sm:gap-2">
        {steps.map((name, i) => {
          const current = name === step
          const inside = (
            <>
              <span
                aria-hidden="true"
                className={`tabular grid size-7 flex-none place-content-center rounded-full border text-sm font-semibold ${
                  current ? 'border-accent bg-accent text-accent-ink' : i < at ? 'border-accent text-accent-text' : 'border-line-strong text-ink-2'
                }`}
              >
                {i < at ? <Icon name="check" className="size-4" /> : number(i + 1)}
              </span>
              <span className={current ? 'font-semibold' : 'max-md:sr-only'}>{s.steps[name]}</span>
            </>
          )
          const look = 'inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-1.5 text-sm'
          return (
            <li key={name} className="flex items-center gap-1 sm:gap-2">
              {i > 0 && <span aria-hidden="true" className="h-px w-6 bg-line-strong max-sm:hidden" />}
              {open.includes(name) ? (
                <Link to={{ search: `?step=${name}` }} aria-current={current ? 'step' : undefined} className={`${look} hover:bg-raised`}>
                  {inside}
                </Link>
              ) : (
                <span aria-disabled="true" className={`${look} text-muted`}>
                  {inside}
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
