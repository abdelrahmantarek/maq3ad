import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Button } from '../../../components/ui/Button'
import { Icon } from '../../../components/ui/Icon'
import { showFirstProblem } from '../../../components/ui/showFirstProblem'
import { ActionError, Note } from '../../../components/ui/States'
import { toast } from '../../../components/ui/toast'
import { isApiError } from '../../../lib/api'
import { useTitle } from '../../../lib/prefs'
import { useAction } from '../../../lib/useAction'
import { stadiumsApi, type PanelStadiumDetail } from '../api'
import { canSave, draftOf, steps, type Brush } from '../builder'
import { problemsOf } from '../problems'
import { useBuilder } from '../useBuilder'
import { useStadiumText } from '../useStadiumText'
import { useUseText } from '../useUseText'
import { BlockStep } from './BlockStep'
import { BrushPicker } from './BrushPicker'
import { CategoryList } from './CategoryList'
import { PreviewMap } from './PreviewMap'
import { PreviewStep } from './PreviewStep'
import { SizeStep } from './SizeStep'
import { StadiumPlan } from './StadiumPlan'
import { Steps } from './Steps'
import { TemplateStep } from './TemplateStep'

export function Builder({ stadium, onConflict }: { stadium?: PanelStadiumDetail; onConflict?: () => void }) {
  const text = useStadiumText()
  const { t, s, of, fill, count, digits } = text
  const title = stadium ? fill(s.builder.editTitle, { name: of(stadium.name) }) : s.builder.newTitle
  useTitle(title)
  const navigate = useNavigate()
  const work = useBuilder(stadium)
  const { state, dispatch, plan, uses, sums, open } = work

  // The step is in the address, so the Back button goes to the step before and not out of the builder.
  const [params] = useSearchParams()
  const wanted = steps.find((name) => name === params.get('step')) ?? 'template'
  const step = open.includes(wanted) ? wanted : open[open.length - 1]
  const at = steps.indexOf(step)
  const heading = useRef<HTMLHeadingElement>(null)
  const shown = useRef(step)
  useEffect(() => {
    if (shown.current === step) return
    shown.current = step
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [step])

  const form = useRef<HTMLFormElement>(null)
  const [checked, setChecked] = useState(false)
  const problems = problemsOf(step, state, plan, sums, text)

  const [picked, setBrush] = useState<Brush>({ kind: 'category', id: state.categories[0].id })
  const brush: Brush =
    picked.kind === 'category' && !state.categories.some((c) => c.id === picked.id)
      ? { kind: 'category', id: state.categories[0].id }
      : picked
  const inWords = useUseText(state.categories)
  const [said, say] = useState('')
  function paint(labels: string[]) {
    dispatch({ type: 'paint', labels, brush })
    const use = brush.kind === 'category' ? inWords({ category: brush.id }) : brush.kind === 'closed' ? s.map.closed : s.map.away
    say(
      labels.length === 1
        ? fill(s.builder.categories.painted, { label: digits(labels[0]), use })
        : fill(s.builder.categories.paintedMany, { blocks: count(labels.length, s.blockCount), use }),
    )
  }

  const save = useAction(
    (_: void, requestId) => {
      const draft = draftOf(state, plan)
      return stadium
        ? stadiumsApi.saveLayout(stadium.id, { version: stadium.version, ...draft })
        : stadiumsApi.create({ requestId, name: trimmed(state.name), city: trimmed(state.city), ...draft })
    },
    (error) => {
      if (isApiError(error, 'version_conflict')) onConflict?.()
    },
  )
  const showProblem = () => requestAnimationFrame(() => form.current && showFirstProblem(form.current))

  function goOn() {
    if (problems.length > 0) showProblem()
    else void navigate({ search: `?step=${steps[at + 1]}` })
  }

  async function submit() {
    if (step !== 'preview') return
    setChecked(true)
    if (!canSave(state, open)) return showProblem()
    const saved = await save.start()
    if (!saved) return showProblem()
    work.forget()
    toast(stadium ? s.builder.preview.saved : s.builder.preview.created)
    void navigate(`/stadiums/${saved.id}`, { replace: true })
  }

  const headings = {
    template: s.builder.template,
    size: s.builder.size,
    categories: s.builder.categories,
    preview: { title: s.builder.preview.title, hint: null },
  }[step]
  const capacity = count(plan.seatCount, s.seats)
  const mapLabel = fill(s.map.draft, { seats: capacity })
  const sizing = step === 'size'
  const painting = step === 'categories'
  const nothingNew = !!stadium && !work.changed

  return (
    <form
      ref={form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
      // Tab must not leave the focus under the bars at the top and the bottom.
      className="flex flex-1 flex-col [&_:is(input,button)]:scroll-mt-48 [&_:is(input,button)]:scroll-mb-40"
    >
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 md:px-6 md:py-7">
        <Link to={stadium ? `/stadiums/${stadium.id}` : '/stadiums'} className="-ms-1 mb-2 inline-flex min-h-11 items-center gap-1 text-ink-2 hover:text-ink">
          <Icon name="back" className="size-4" />
          {stadium ? s.builder.backToStadium : s.back}
        </Link>
        <h1 className="mb-3 text-2xl leading-tight font-semibold">{title}</h1>
        <Steps step={step} open={open} />

        {work.replaced ? (
          <DraftNote text={s.builder.changedElsewhere} action={s.builder.openCurrent} warn onAction={work.startOver} />
        ) : (
          work.restored && work.changed && <DraftNote text={s.builder.restored} action={s.builder.startOver} onAction={work.startOver} />
        )}

        <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold outline-none">
          {headings.title}
        </h2>
        {headings.hint && <p className="mt-1 max-w-2xl text-ink-2">{headings.hint}</p>}

        <div className="mt-4">
          {step === 'template' ? (
            <TemplateStep state={state} dispatch={dispatch} />
          ) : (
            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(23rem,26rem)] lg:grid-rows-[auto_1fr]">
              {(painting || problems.length > 0) && (
                <div className="grid min-w-0 grid-cols-1 gap-4 lg:col-start-2">
                  {problems.length > 0 && <Problems problems={problems} />}
                  {painting && <CategoryList state={state} sums={sums} dispatch={dispatch} />}
                </div>
              )}
              {/* The map stays beside the fields on a wide screen; on a small one only the brush does. */}
              <div className="contents lg:sticky lg:top-20 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:grid lg:gap-4">
                <div className="mx-auto w-full max-w-2xl rounded-xl border border-line bg-surface p-3 sm:p-4 lg:max-w-none">
                  {step === 'preview' ? (
                    <PreviewMap plan={plan} uses={uses} categories={state.categories} label={mapLabel} />
                  ) : (
                    <StadiumPlan
                      map={plan.map}
                      uses={sizing ? undefined : uses}
                      categories={state.categories}
                      label={mapLabel}
                      onPick={painting ? (block) => paint([block]) : undefined}
                      className={painting ? 'lg:max-h-[calc(100dvh-20rem)]' : 'lg:max-h-[calc(100dvh-14rem)]'}
                    />
                  )}
                </div>
                {painting && (
                  <div className="min-w-0 rounded-xl border border-line bg-surface p-3 max-lg:sticky max-lg:top-16 max-lg:z-10 sm:p-4">
                    <BrushPicker categories={state.categories} brush={brush} onChange={setBrush} />
                  </div>
                )}
              </div>
              <div className="min-w-0 lg:col-start-2">
                {sizing && <SizeStep design={state.design} plan={plan} dispatch={dispatch} />}
                {painting && <BlockStep state={state} plan={plan} uses={uses} onPaint={paint} dispatch={dispatch} />}
                {step === 'preview' && (
                  <PreviewStep state={state} plan={plan} uses={uses} sums={sums} editing={!!stadium} checked={checked} dispatch={dispatch} />
                )}
              </div>
            </div>
          )}
        </div>
        {save.error !== null && !save.busy && (
          <div className="mt-4">
            <ActionError error={save.error} />
          </div>
        )}
        <p role="status" className="sr-only">
          {said}
        </p>
      </div>

      {/* Above the sections bar of a phone. */}
      <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 border-t border-line bg-surface md:bottom-0">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 md:px-6">
          <p className="flex-1">
            <span className="block text-sm text-ink-2">{s.builder.capacity}</span>
            <span role="status" className="tabular font-semibold">
              {capacity}
            </span>
          </p>
          <div className="ms-auto flex gap-2 sm:gap-3">
            {at > 0 && (
              <Button icon="back" onClick={() => void navigate({ search: `?step=${steps[at - 1]}` })}>
                <span className="max-sm:sr-only">{t.actions.previous}</span>
              </Button>
            )}
            {step === 'preview' ? (
              <Button type="submit" variant="primary" busy={save.busy} disabled={nothingNew}>
                {stadium ? s.builder.preview.save : s.builder.preview.create}
              </Button>
            ) : (
              <Button variant="primary" onClick={goOn}>
                {t.actions.next}
                <Icon name="forward" />
              </Button>
            )}
          </div>
          {step === 'preview' && nothingNew && <p className="w-full text-end text-sm text-ink-2">{s.builder.unchanged}</p>}
        </div>
      </div>
    </form>
  )
}

const trimmed = ({ ar, en }: { ar: string; en: string }) => ({ ar: ar.trim(), en: en.trim() })

function Problems({ problems }: { problems: string[] }) {
  const { s } = useStadiumText()
  return (
    <div data-problem className="scroll-mt-20 rounded-lg bg-warn-soft px-3 py-2.5 text-warn">
      <p className="font-medium">{s.builder.problems}</p>
      <ul className="mt-1 list-disc ps-5">
        {problems.map((problem) => (
          <li key={problem}>{problem}</li>
        ))}
      </ul>
    </div>
  )
}

function DraftNote({ text, action, warn, onAction }: { text: string; action: string; warn?: boolean; onAction: () => void }) {
  return (
    <div className="mb-5 grid gap-2 sm:flex sm:items-center">
      <div className="min-w-0 flex-1">
        <Note tone={warn ? 'warn' : 'info'} icon={warn ? 'warning' : undefined}>
          {text}
        </Note>
      </div>
      <Button onClick={onAction}>{action}</Button>
    </div>
  )
}
