import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icon, type IconName } from './Icon'

export type MenuItem = { label: string; icon?: IconName; onSelect: () => void; danger?: boolean; hint?: string }

/** A short list of actions next to what was pressed. Arrows move, Escape closes, focus returns. */
export function Menu({
  anchor,
  label,
  header,
  items,
  onClose,
}: {
  anchor: DOMRect
  label: string
  header?: ReactNode
  items: MenuItem[]
  onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })

  useLayoutEffect(() => {
    const box = ref.current?.getBoundingClientRect()
    if (!box) return
    const gap = 6
    const rtl = document.documentElement.dir === 'rtl'
    const start = rtl ? anchor.right - box.width : anchor.left
    const below = anchor.bottom + gap + box.height <= window.innerHeight - 8
    setPosition({
      left: Math.min(Math.max(8, start), window.innerWidth - box.width - 8),
      top: Math.max(8, below ? anchor.bottom + gap : anchor.top - gap - box.height),
    })
  }, [anchor])

  useEffect(() => {
    const opener = document.activeElement
    ref.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus({ preventScroll: true })
    const outside = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) close.current()
    }
    const moved = () => close.current()
    document.addEventListener('pointerdown', outside, true)
    window.addEventListener('resize', moved)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('resize', moved)
      if (opener instanceof HTMLElement && opener.isConnected && document.activeElement === document.body) {
        opener.focus({ preventScroll: true })
      }
    }
  }, [])

  function onKeyDown(event: KeyboardEvent) {
    const options = [...(ref.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])]
    const index = options.indexOf(document.activeElement as HTMLElement)
    const go = (to: number) => options[(to + options.length) % options.length]?.focus()
    if (event.key === 'ArrowDown') go(index + 1)
    else if (event.key === 'ArrowUp') go(index - 1)
    else if (event.key === 'Home') go(0)
    else if (event.key === 'End') go(options.length - 1)
    else if (event.key === 'Escape' || event.key === 'Tab') onClose()
    else return
    event.preventDefault()
    event.stopPropagation()
  }

  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      data-popup=""
      onKeyDown={onKeyDown}
      style={position ? { left: position.left, top: position.top } : { left: 0, top: 0, visibility: 'hidden' }}
      className="pop fixed z-50 max-w-[calc(100vw-1rem)] min-w-56 overflow-hidden rounded-xl border border-line bg-surface p-1.5 shadow-float"
    >
      {header && <div className="border-b border-line px-3 pt-1.5 pb-2.5 text-sm">{header}</div>}
      <div className={header ? 'pt-1.5' : ''}>
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            role="menuitem"
            tabIndex={-1}
            onClick={() => {
              onClose()
              item.onSelect()
            }}
            className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-start hover:bg-raised focus-visible:bg-raised ${
              item.danger ? 'text-bad' : ''
            }`}
          >
            {item.icon && <Icon name={item.icon} className="size-5 opacity-80" />}
            <span>
              {item.label}
              {item.hint && <span className="block text-sm text-muted">{item.hint}</span>}
            </span>
          </button>
        ))}
      </div>
    </div>,
    document.body,
  )
}
