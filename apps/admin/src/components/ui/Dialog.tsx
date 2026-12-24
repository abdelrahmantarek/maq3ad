import { useEffect, useId, useRef, type ReactNode } from 'react'
import { useText } from '../../lib/prefs'
import { IconButton } from './Button'

type Common = {
  title: string
  onClose: () => void
  children: ReactNode
  /** Buttons at the end; they stay visible while the body scrolls. */
  footer?: ReactNode
}

/** Goes to the first field a form marked as wrong, or to its message: in a long form either can be out of sight. */
function showFirstProblem(form: ParentNode) {
  const field = form.querySelector<HTMLElement>('[aria-invalid="true"]')
  if (field) {
    field.focus({ preventScroll: true })
    // In the middle, so that its label and its message show with it.
    field.scrollIntoView({ block: 'center' })
  } else form.querySelector('[data-problem], [role="alert"]')?.scrollIntoView({ block: 'nearest' })
}

/** Keeps a native dialog open for as long as the component is mounted and returns the focus after it. */
function useModal(modal: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const opener = document.activeElement
    if (modal) dialog.showModal()
    else dialog.show()
    // Start at the first field instead of the close button; on a phone that would bring up the keyboard.
    if (modal && window.matchMedia('(pointer: fine)').matches) {
      dialog.querySelector<HTMLElement>('form :is(input, textarea, [role=combobox]):not([type=hidden], :disabled)')?.focus()
    }
    const cancel = (event: Event) => {
      event.preventDefault()
      close.current()
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog:modal, [data-popup]')) close.current()
    }
    dialog.addEventListener('cancel', cancel)
    if (!modal) document.addEventListener('keydown', escape)
    return () => {
      dialog.removeEventListener('cancel', cancel)
      document.removeEventListener('keydown', escape)
      dialog.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [modal])
  return ref
}

/** A window in the middle of wide screens and a sheet from the bottom edge on phones. */
export function Dialog({
  title,
  onClose,
  children,
  footer,
  wide,
  onSubmit,
}: Common & { wide?: boolean; onSubmit?: () => void | Promise<unknown> }) {
  const ref = useModal(true, onClose)
  const id = useId()
  const { t } = useText()
  const content = (
    <>
      <header className="flex items-start gap-2 ps-5 pe-3 pt-3">
        <h2 id={id} className="flex-1 pt-2 text-lg leading-snug font-semibold">
          {title}
        </h2>
        <IconButton icon="close" label={t.actions.close} onClick={onClose} />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-3">{children}</div>
      {footer && (
        <footer className="flex flex-col-reverse gap-2 border-t border-line px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end">
          {footer}
        </footer>
      )}
    </>
  )
  const layout = 'flex max-h-[inherit] flex-col'
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      className={`sheet m-0 mt-auto max-h-[92dvh] w-full max-w-full overflow-hidden rounded-t-2xl bg-surface shadow-float sm:m-auto sm:rounded-2xl ${
        wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'
      }`}
    >
      {onSubmit ? (
        <form
          noValidate
          className={layout}
          onSubmit={(event) => {
            event.preventDefault()
            const form = event.currentTarget
            const show = () => requestAnimationFrame(() => showFirstProblem(form))
            const sent = onSubmit()
            // Once for what the form checks itself, and once more for what the server answers.
            show()
            void sent?.then(show, show)
          }}
        >
          {content}
        </form>
      ) : (
        <div className={layout}>{content}</div>
      )}
    </dialog>
  )
}

/** Details beside the content on wide screens (which stays usable) and over it on phones. */
export function SidePanel({ title, onClose, children, footer, modal }: Common & { modal: boolean }) {
  const ref = useModal(modal, onClose)
  const id = useId()
  const { t } = useText()
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      className="panel-side fixed inset-y-0 start-auto end-0 z-10 m-0 ms-auto h-dvh max-h-dvh w-full max-w-full bg-surface md:top-14 md:h-[calc(100dvh-3.5rem)] md:w-(--side-panel) md:border-s md:border-line"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-2 border-b border-line ps-5 pe-3 py-2">
          <h2 id={id} className="flex-1 font-semibold">
            {title}
          </h2>
          <IconButton icon="close" label={t.actions.close} onClick={onClose} />
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        {footer && (
          <footer className="border-t border-line px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</footer>
        )}
      </div>
    </dialog>
  )
}
