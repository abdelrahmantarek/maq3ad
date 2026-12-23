import { useCallback, useSyncExternalStore } from 'react'

export function useMedia(query: string): boolean {
  const subscribe = useCallback(
    (notify: () => void) => {
      const media = window.matchMedia(query)
      media.addEventListener('change', notify)
      return () => media.removeEventListener('change', notify)
    },
    [query],
  )
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches)
}

/** Tablets and wider: columns side by side, panels beside the content. */
export const useWide = () => useMedia('(min-width: 48rem)')
export const useDesktop = () => useMedia('(min-width: 64rem)')
