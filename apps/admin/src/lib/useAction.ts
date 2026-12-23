import { useCallback, useRef, useState } from 'react'
import { newRequestId } from './api/client'

/**
 * One write at a time. The request id belongs to the intent: it is kept for retries after a
 * lost answer and replaced once the call has an outcome.
 */
export function useAction<Result, Input = void>(
  run: (input: Input, requestId: string) => Promise<Result>,
  onFailure?: (error: unknown) => void,
) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const running = useRef(false)
  const requestId = useRef<string | null>(null)

  const start = async (input: Input): Promise<Result | undefined> => {
    if (running.current) return undefined
    running.current = true
    setBusy(true)
    setError(null)
    requestId.current ??= newRequestId()
    try {
      const result = await run(input, requestId.current)
      requestId.current = null
      return result
    } catch (failure) {
      const status = (failure as { status?: number }).status
      // An answer from the server settles this intent; silence does not.
      if (status !== undefined && status > 0 && status < 500) requestId.current = null
      setError(failure)
      onFailure?.(failure)
      return undefined
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  const reset = useCallback(() => {
    setError(null)
    requestId.current = null
  }, [])
  return { start, busy, error, reset }
}
