import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useText } from '../../lib/prefs'
import { Button, IconButton } from './Button'
import { Form } from './Form'
import { useUnsaved } from './useUnsaved'

type Common = {
  title: string
  onClose: () => void
  children: ReactNode
  /** Buttons at the end; they stay visible while the body scrolls. */
  footer?: ReactNode
}

/**
 * Keeps a native dialog open for as long as the component is mounted and returns the focus after it.
 * `onClose` is what Escape and the back gesture ask for, and with `beside` a press outside as well.
 */
function useModal(modal: boolean, onClose: () => void, beside = false) {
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
      if (event.cancelable) close.current()
    }
    // Asked again and again the browser closes a dialog without waiting for an answer.
    const closed = () => {
      if (dialog.open) return
      if (modal) dialog.showModal()
      close.current()
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog:modal, [data-popup]')) close.current()
    }
    // Both ends of the press count: selecting text may end outside. A press that closes an open list does that only.
    let outside = false
    const press = (event: PointerEvent) => {
      outside = event.target === dialog && !dialog.querySelector(':popover-open')
    }
    const click = (event: MouseEvent) => {
      if (outside && event.target === dialog) close.current()
    }
    dialog.addEventListener('cancel', cancel)
    dialog.addEventListener('close', closed)
    if (!modal) document.addEventListener('keydown', escape)
    if (beside) {
      window.addEventListener('pointerdown', press, true)
      dialog.addEventListener('click', click)
    }
    return () => {
      dialog.removeEventListener('cancel', cancel)
      dialog.removeEventListener('close', closed)
      document.removeEventListener('keydown', escape)
      window.removeEventListener('pointerdown', press, true)
      dialog.removeEventListener('click', click)
      dialog.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [modal, beside])
  return ref
}

/**
 * A window in the middle of wide screens and a sheet from the bottom edge on phones. With `onSubmit` it is a
 * form, which asks before it closes with changes in it; its own cancel button is a decision and does not ask.
 */
export function Dialog({ title, onClose, children, footer, wide, onSubmit }: Common & { wide?: boolean; onSubmit?: () => unknown }) {
  const form = useRef<HTMLFormElement>(null)
  const unsaved = useUnsaved(form)
  const [asking, setAsking] = useState(false)
  const leave = () => (unsaved() ? setAsking(true) : onClose())
  const ref = useModal(true, leave, onSubmit !== undefined)
  const id = useId()
  const { t } = useText()
  const content = (
    <>
      <header className="flex items-start gap-2 ps-5 pe-3 pt-3">
        <h2 id={id} className="flex-1 pt-2 text-lg leading-snug font-semibold">
          {title}
        </h2>
        <IconButton icon="close" label={t.actions.close} onClick={leave} />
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
    <>
      <dialog
        ref={ref}
        aria-labelledby={id}
        className={`sheet m-0 mt-auto max-h-[92dvh] w-full max-w-full overflow-hidden rounded-t-2xl bg-surface shadow-float sm:m-auto sm:rounded-2xl ${
          wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'
        }`}
      >
        {onSubmit ? (
          <Form ref={form} className={layout} onSubmit={onSubmit}>
            {content}
          </Form>
        ) : (
          <div className={layout}>{content}</div>
        )}
      </dialog>
      {asking && (
        <Dialog
          title={t.form.unsaved.title}
          onClose={() => setAsking(false)}
          footer={
            <>
              <Button onClick={onClose}>{t.form.unsaved.discard}</Button>
              <Button variant="primary" onClick={() => setAsking(false)}>
                {t.form.unsaved.stay}
              </Button>
            </>
          }
        >
          <p className="pb-1">{t.form.unsaved.text}</p>
        </Dialog>
      )}
    </>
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
