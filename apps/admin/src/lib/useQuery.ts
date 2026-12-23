import { useCallback, useEffect, useRef, useState } from 'react'
import { isAbort } from './api/problem'

export type Query<T> = {
  /** The last answer for the current key, or the previous key's while `keep` is on. */
  data: T | undefined
  error: unknown
  loading: boolean
  /** True while showing the answer of another key. */
  stale: boolean
  reload: () => void
  setData: (data: T) => void
}

type Answer<T> = { key: string | null; data: T | undefined; error: unknown; attempt: number }

/**
 * Loads something for a key and aborts it when the key changes. Pass `null` to wait.
 * With `keep`, the previous answer stays on screen until the next one arrives.
 */
export function useQuery<T>(
  key: string | null,
  load: (signal: AbortSignal) => Promise<T>,
  options: { keep?: boolean } = {},
): Query<T> {
  const [answer, setAnswer] = useState<Answer<T>>({ key: null, data: undefined, error: null, attempt: -1 })
  const [attempt, setAttempt] = useState(0)
  const loader = useRef(load)
  useEffect(() => {
    loader.current = load
  })

  useEffect(() => {
    if (key === null) return
    const controller = new AbortController()
    loader.current(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setAnswer({ key, data, error: null, attempt })
      },
      (error: unknown) => {
        if (controller.signal.aborted || isAbort(error)) return
        setAnswer((last) => ({ key: last.key, data: last.data, error, attempt }))
      },
    )
    return () => controller.abort()
  }, [key, attempt])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  const setData = useCallback((data: T) => setAnswer((last) => ({ ...last, data, error: null })), [])
  const failed = answer.error !== null && answer.attempt === attempt
  const stale = answer.key !== key
  return {
    data: stale && !options.keep ? undefined : answer.data,
    error: failed ? answer.error : null,
    loading: key !== null && !failed && (stale || answer.attempt !== attempt),
    stale: key !== null && stale && answer.key !== null,
    reload,
    setData,
  }
}
