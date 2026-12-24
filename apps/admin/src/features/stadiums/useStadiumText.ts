import { useMemo } from 'react'
import { stadiums as ar } from '../../i18n/ar/stadiums'
import { stadiums as en } from '../../i18n/en/stadiums'
import { useText } from '../../lib/prefs'

export const stadiumTexts = { ar, en }

/** `useText()` with the texts of this section as `s`. They are many, so only its pages download them. */
export function useStadiumText() {
  const text = useText()
  return useMemo(() => ({ ...text, s: stadiumTexts[text.lang] }), [text])
}

export type StadiumText = ReturnType<typeof useStadiumText>
