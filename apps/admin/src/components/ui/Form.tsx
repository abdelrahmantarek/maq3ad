import { useEffect, useRef, type FormEvent, type ReactNode, type RefObject } from 'react'
import { showFirstProblem } from './showFirstProblem'

/**
 * The form behind every page and window that sends something. When it is refused, by its own checks or
 * by the server, it goes to the first thing that is wrong: in a long form that can be out of sight.
 */
export function Form({
  onSubmit,
  ref,
  className,
  children,
}: {
  onSubmit: () => unknown
  ref?: RefObject<HTMLFormElement | null>
  className?: string
  children: ReactNode
}) {
  const own = useRef<HTMLFormElement>(null)
  const form = ref ?? own
  /** Sent, and nothing that is wrong has been shown yet. */
  const sent = useRef(false)
  const show = () => {
    if (sent.current && form.current && showFirstProblem(form.current)) sent.current = false
  }
  // The server's answer arrives with some later render.
  useEffect(show)

  function submit(event: FormEvent) {
    event.preventDefault()
    sent.current = true
    onSubmit()
    // Sent again with the same mistakes nothing renders.
    requestAnimationFrame(show)
  }
  return (
    // Whoever goes on typing is not taken away from there.
    <form ref={form} noValidate className={className} onSubmit={submit} onChange={() => (sent.current = false)}>
      {children}
    </form>
  )
}
