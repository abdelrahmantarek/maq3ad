import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import type { PanelBookingEvent } from '../bookings/api'
import { dropProblem, targetAt, type Board, type DropProblem, type Target } from './model'

export type Drag = { booking: PanelBookingEvent; target: Target; problem: DropProblem | null; moved: boolean }

const MOUSE_DISTANCE = 6
const HOLD_MS = 380
const HOLD_TOLERANCE = 10
const EDGE = 48
/** The sticky column heads cover this much of the top. */
const HEADER = 48

/**
 * Moves a booking with pointer events. A mouse starts after a few pixels; a finger has to rest
 * on the card first, so scrolling the board still works. Escape puts the booking back.
 */
export function useDrag({
  board,
  zone,
  scroller,
  onDrop,
  onCancel,
}: {
  board: Board
  zone: string
  scroller: () => Element | null
  onDrop: (drag: Drag) => void
  onCancel: () => void
}) {
  const [drag, setDrag] = useState<Drag | null>(null)
  /** Swallows the click that the browser sends after a drag. */
  const justDragged = useRef(false)
  const stop = useRef<(() => void) | null>(null)
  const latest = useRef({ board, zone, scroller, onDrop, onCancel })
  useEffect(() => {
    latest.current = { board, zone, scroller, onDrop, onCancel }
  })
  useEffect(() => () => stop.current?.(), [])

  const begin = useCallback((event: ReactPointerEvent<HTMLElement>, booking: PanelBookingEvent, column: string) => {
    if (event.button !== 0 || stop.current) return
    const card = event.currentTarget
    const pointer = event.pointerId
    const touch = event.pointerType !== 'mouse'
    const from = { x: event.clientX, y: event.clientY }
    const grab = event.clientY - card.getBoundingClientRect().top
    let last = { ...from }
    let active = false
    let current: Drag | null = null
    let frame = 0
    let holding = 0

    const locate = () => {
      const { board: now, zone: timeZone } = latest.current
      const columns = [...document.querySelectorAll<HTMLElement>('[data-column]')]
      let best: { element: HTMLElement; distance: number } | null = null
      for (const element of columns) {
        const box = element.getBoundingClientRect()
        const distance = last.x < box.left ? box.left - last.x : last.x > box.right ? last.x - box.right : 0
        if (!best || distance < best.distance) best = { element, distance }
      }
      const found = best && now.columns.find((c) => c.key === best.element.dataset.column)
      if (!best || !found) return
      const box = best.element.getBoundingClientRect()
      const minute = now.axis.start + ((last.y - grab - box.top) / box.height) * (now.axis.end - now.axis.start)
      const target = targetAt(found, minute, timeZone)
      if (current && current.target.column === target.column && current.target.start === target.start) return
      const home = target.column === column && target.at === Date.parse(booking.startsAt)
      const from = now.columns.find((c) => c.resource.pitchId === booking.pitchId)?.resource
      current = { booking, target, problem: home ? null : dropProblem(found, target.start, booking, from), moved: !home }
      setDrag(current)
    }

    const scroll = () => {
      const element = latest.current.scroller()
      if (element) {
        const box = element.getBoundingClientRect()
        const speed = (near: number) => Math.ceil(((EDGE - near) / EDGE) * 14)
        const top = last.y - box.top - HEADER
        const bottom = box.bottom - last.y
        if (top < EDGE) element.scrollTop -= speed(Math.max(0, top))
        else if (bottom < EDGE) element.scrollTop += speed(Math.max(0, bottom))
        if (last.x - box.left < EDGE) element.scrollLeft -= speed(Math.max(0, last.x - box.left))
        else if (box.right - last.x < EDGE) element.scrollLeft += speed(Math.max(0, box.right - last.x))
      }
      locate()
      frame = requestAnimationFrame(scroll)
    }

    const start = () => {
      active = true
      justDragged.current = true
      card.setPointerCapture?.(pointer)
      document.documentElement.style.cursor = 'grabbing'
      if (touch) navigator.vibrate?.(12)
      frame = requestAnimationFrame(scroll)
    }
    /** `held` while the button is still down: the click that follows its release is not a press either. */
    const finish = (held = false) => {
      cancelAnimationFrame(frame)
      window.clearTimeout(holding)
      document.documentElement.style.cursor = ''
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', lost)
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('touchmove', hold)
      window.removeEventListener('contextmenu', menu)
      stop.current = null
      setDrag(null)
      const settle = () => {
        window.setTimeout(() => {
          justDragged.current = false
        }, 0)
      }
      if (held) window.addEventListener('pointerup', settle, { once: true })
      else settle()
    }
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointer) return
      last = { x: e.clientX, y: e.clientY }
      if (active) return
      const distance = Math.hypot(last.x - from.x, last.y - from.y)
      if (touch) {
        if (distance > HOLD_TOLERANCE) finish()
      } else if (distance > MOUSE_DISTANCE) start()
    }
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pointer) return
      if (active) locate()
      const result = active ? current : null
      finish()
      if (result?.moved) latest.current.onDrop(result)
    }
    const cancel = (held: boolean) => {
      const was = active
      finish(held)
      if (was) latest.current.onCancel()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !active) return
      e.preventDefault()
      e.stopPropagation()
      cancel(true)
    }
    const lost = () => cancel(false)
    // Once the card is picked up the finger moves the card, not the page.
    const hold = (e: TouchEvent) => {
      if (active) e.preventDefault()
    }
    const menu = (e: Event) => {
      if (touch) e.preventDefault()
    }

    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', lost)
    window.addEventListener('keydown', key, true)
    window.addEventListener('touchmove', hold, { passive: false })
    window.addEventListener('contextmenu', menu)
    if (touch) holding = window.setTimeout(start, HOLD_MS)
    stop.current = () => finish()
  }, [])

  return { drag, begin, justDragged }
}
