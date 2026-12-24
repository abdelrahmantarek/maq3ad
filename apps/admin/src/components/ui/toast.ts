import { useSyncExternalStore, type ReactNode } from 'react'

export type Toast = { id: number; tone: 'good' | 'bad'; text: ReactNode }

let toasts: Toast[] = []
let next = 1
const listeners = new Set<() => void>()

function publish(list: Toast[]) {
  toasts = list
  for (const listener of listeners) listener()
}

/** Says what just happened. Problems stay longer than confirmations. */
export function toast(text: ReactNode, tone: Toast['tone'] = 'good'): void {
  const id = next++
  publish([...toasts.filter((t) => t.text !== text).slice(-2), { id, tone, text }])
  setTimeout(() => dismissToast(id), tone === 'good' ? 5000 : 9000)
}

export function dismissToast(id: number): void {
  publish(toasts.filter((t) => t.id !== id))
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useToasts = () => useSyncExternalStore(subscribe, () => toasts)
