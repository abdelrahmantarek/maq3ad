import { useMemo } from 'react'
import { stadiumTexts } from '../../i18n/stadiums'
import { useText } from '../../lib/prefs'

/** `useText()` with the texts of this section as `s`. */
export function useStadiumText() {
  const text = useText()
  return useMemo(() => ({ ...text, s: stadiumTexts[text.lang] }), [text])
}

export type StadiumText = ReturnType<typeof useStadiumText>
