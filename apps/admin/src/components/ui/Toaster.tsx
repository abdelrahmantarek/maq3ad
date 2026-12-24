import { useEffect, useRef } from 'react'
import { useText } from '../../lib/prefs'
import { Icon } from './Icon'
import { dismissToast, useToasts } from './toast'

/** Lives in the top layer so messages are visible above open dialogs too. */
export function Toaster() {
  const { t } = useText()
  const list = useToasts()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    if (element.matches(':popover-open')) element.hidePopover()
    if (list.length > 0) element.showPopover()
  }, [list])
  return (
    <div
      ref={ref}
      popover="manual"
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 top-auto bottom-20 mx-auto w-fit max-w-[calc(100vw-2rem)] overflow-visible bg-transparent md:bottom-6"
    >
      <ul className="grid gap-2">
        {list.map((item) => (
          <li
            key={item.id}
            className={`pop flex max-w-xl items-start gap-3 rounded-xl border px-4 py-3 text-ink shadow-float ${
              item.tone === 'good' ? 'border-accent bg-raised' : 'border-bad bg-raised'
            }`}
          >
            <Icon name={item.tone === 'good' ? 'check' : 'warning'} className={`mt-0.5 size-5 ${item.tone === 'good' ? 'text-accent-text' : 'text-bad'}`} />
            <span className="flex-1">{item.text}</span>
            <button
              type="button"
              aria-label={t.actions.close}
              onClick={() => dismissToast(item.id)}
              className="touch-area -me-2 -mt-1.5 flex size-9 flex-none items-center justify-center rounded-lg text-muted hover:text-ink"
            >
              <Icon name="close" className="size-4" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
