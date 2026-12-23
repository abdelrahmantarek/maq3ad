import { useEffect, useState } from 'react'

/**
 * The server is the clock. Every response that carries `serverTime` corrects the offset, so
 * countdowns and the "now" line are right even when the device's clock is not.
 */
let offset = 0

export function syncClock(serverTime: string | undefined): void {
  if (!serverTime) return
  const server = Date.parse(serverTime)
  if (!Number.isNaN(server)) offset = server - Date.now()
}

export function serverNow(): number {
  return Date.now() + offset
}

/** Re-renders the caller every `interval` milliseconds with the server's time. */
export function useNow(interval: number): number {
  const [now, setNow] = useState(serverNow)
  useEffect(() => {
    const timer = setInterval(() => setNow(serverNow()), interval)
    return () => clearInterval(timer)
  }, [interval])
  return now
}
