import type { ReactNode } from 'react'
import { isApiError } from '../../lib/api'
import { errorText } from '../../lib/errorText'
import { useText } from '../../lib/prefs'
import { Button } from './Button'
import { Icon, type IconName } from './Icon'

export function Skeleton({ className = '' }: { className?: string }) {
  return <span aria-hidden="true" className={`shimmer block rounded-md bg-line/70 ${className}`} />
}

export function SkeletonRows({ rows = 8 }: { rows?: number }) {
  const { t } = useText()
  return (
    <div role="status" aria-label={t.states.loading} className="grid gap-3 py-2">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-12" />
      ))}
    </div>
  )
}

export function Empty({ icon = 'search', title, text, action }: { icon?: IconName; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="grid justify-items-center gap-2 px-4 py-14 text-center">
      <Icon name={icon} className="size-8 text-muted" />
      <p className="text-lg font-semibold">{title}</p>
      {text && <p className="max-w-md text-ink-2">{text}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useText()
  return (
    <div role="alert" className="grid justify-items-center gap-2 px-4 py-14 text-center">
      <Icon name="warning" className="size-8 text-bad" />
      <p className="text-lg font-semibold">{t.states.loadFailed}</p>
      <p className="max-w-md text-ink-2">{errorText(error, t)}</p>
      {/* What is gone does not come back by asking again. */}
      {!isApiError(error, 'not_found') && (
        <Button className="mt-2" icon="refresh" onClick={onRetry}>
          {t.actions.retry}
        </Button>
      )}
    </div>
  )
}

/** The answer of a failed write, next to the button that caused it. */
export function ActionError({ error, text }: { error?: unknown; text?: string }) {
  const { t } = useText()
  if (!error && !text) return null
  return (
    <p role="alert" className="flex items-start gap-2 rounded-lg bg-bad-soft px-3 py-2.5 text-bad">
      <Icon name="warning" className="mt-0.5 size-5" />
      <span>{text ?? errorText(error, t)}</span>
    </p>
  )
}

export function Note({ tone = 'info', icon, children }: { tone?: 'info' | 'warn' | 'plain'; icon?: IconName; children: ReactNode }) {
  const tones = { info: 'bg-info-soft text-info', warn: 'bg-warn-soft text-warn', plain: 'bg-raised text-ink-2' }
  return (
    <p className={`flex items-start gap-2 rounded-lg px-3 py-2.5 ${tones[tone]}`}>
      {icon && <Icon name={icon} className="mt-0.5 size-5" />}
      <span className="min-w-0">{children}</span>
    </p>
  )
}

/** `bad` is for what was called off or switched off. It looks like a cancelled booking does, in lists and on the board. */
export type Tone = 'good' | 'warn' | 'bad' | 'info' | 'plain' | 'accent'

export function Badge({ tone = 'plain', icon, children }: { tone?: Tone; icon?: IconName; children: ReactNode }) {
  const tones: Record<Tone, string> = {
    good: 'bg-good-soft text-good',
    warn: 'bg-warn-soft text-warn',
    bad: 'bg-(--ended-bg) text-(--ended-ink) outline-1 -outline-offset-1 outline-dashed outline-(--ended-edge)',
    info: 'bg-info-soft text-info',
    accent: 'bg-accent-soft text-accent-text',
    plain: 'bg-raised text-ink-2',
  }
  return (
    <span className={`inline-flex max-w-full items-center gap-1 rounded-md px-2 py-0.5 text-sm font-medium sm:whitespace-nowrap ${tones[tone]}`}>
      {icon && <Icon name={icon} className="size-4" />}
      {children}
    </span>
  )
}

export function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (page: number) => void }) {
  const { t, number, fill, count } = useText()
  const pages = Math.max(1, Math.ceil(total / pageSize))
  return (
    <nav className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm text-ink-2" aria-label={fill(t.states.page, { page: number(page), pages: number(pages) })}>
      <span role="status">{count(total, t.states.results)}</span>
      {pages > 1 && (
        <span className="flex flex-wrap items-center gap-2">
          <Button small icon="back" disabled={page <= 1} onClick={() => onPage(page - 1)}>
            {t.actions.previous}
          </Button>
          <span className="tabular">{fill(t.states.page, { page: number(page), pages: number(pages) })}</span>
          <Button small disabled={page >= pages} onClick={() => onPage(page + 1)}>
            {t.actions.next}
            <Icon name="forward" className="size-4" />
          </Button>
        </span>
      )}
    </nav>
  )
}

/** The frame of every section except the calendar. `beside` leaves room for an open side panel. */
export function Page({
  title,
  intro,
  actions,
  beside,
  children,
}: {
  title: string
  intro?: string
  actions?: ReactNode
  beside?: boolean
  children: ReactNode
}) {
  const page = (
    <div className="mx-auto w-full max-w-7xl px-4 py-5 md:px-6 md:py-7">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-2xl leading-tight font-semibold">{title}</h1>
          {intro && <p className="mt-1 max-w-2xl text-ink-2">{intro}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  )
  return <div className={beside ? 'xl:pe-(--side-panel)' : ''}>{page}</div>
}

export function Facts({ children }: { children: ReactNode }) {
  return <dl className="grid grid-cols-[fit-content(50%)_minmax(0,1fr)] gap-x-4 gap-y-2.5">{children}</dl>
}

export function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="contents">
      <dt className="min-w-[min(6rem,30vw)] text-ink-2">{term}</dt>
      <dd className="min-w-0 font-medium break-words">{children}</dd>
    </div>
  )
}
