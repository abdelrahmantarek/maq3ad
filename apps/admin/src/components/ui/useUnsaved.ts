import { useCallback, useEffect, useRef, type RefObject } from 'react'

/** Everything a form holds: what is typed and chosen, and which switches and choices are on. */
function contentOf(form: HTMLElement): string {
  const frame = form.closest('dialog')
  const held = [...form.querySelectorAll<HTMLElement>('input, textarea, select, [aria-checked], [aria-pressed]')]
    // Not the search box of an open list.
    .filter((control) => control.closest('dialog, [popover]') === frame)
    .map((control) => {
      if (control instanceof HTMLInputElement && control.type === 'checkbox') return control.checked
      if ('value' in control && !(control instanceof HTMLButtonElement)) return control.value
      return control.ariaChecked ?? control.ariaPressed
    })
  return JSON.stringify(held)
}

/**
 * Tells whether somebody changed a form and has not changed it back. It reads the form itself, so no
 * form has to keep count. What loads by itself is not a change: only what follows directly from a
 * press or a key is.
 */
export function useUnsaved(form: RefObject<HTMLFormElement | null>): () => boolean {
  /** The content before the first change, whether something may have changed since, and whether it did. */
  const seen = useRef({ before: '', due: false, changed: false })

  const settle = useCallback(() => {
    if (!seen.current.due || !form.current) return
    seen.current.due = false
    seen.current.changed ||= contentOf(form.current) !== seen.current.before
  }, [form])

  useEffect(() => {
    const element = form.current
    if (!element) return
    const remember = () => {
      settle()
      if (!seen.current.changed) seen.current.before = contentOf(element)
    }
    const look = () => {
      seen.current.due = true
      // After React has drawn what the event did.
      setTimeout(settle)
    }
    const [ahead, following] = [['pointerdown', 'keydown', 'beforeinput'], ['input', 'change', 'click']]
    remember()
    for (const type of ahead) element.addEventListener(type, remember, true)
    for (const type of following) element.addEventListener(type, look)
    return () => {
      for (const type of ahead) element.removeEventListener(type, remember, true)
      for (const type of following) element.removeEventListener(type, look)
    }
  }, [form, settle])

  return () => {
    settle()
    return seen.current.changed && form.current !== null && contentOf(form.current) !== seen.current.before
  }
}
