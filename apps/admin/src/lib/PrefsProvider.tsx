import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { dictionaries } from '../i18n'
import type { Lang } from './format'
import { PrefsContext, type Prefs, type Theme } from './prefs'

/** Language and theme are the only things the panel keeps on the device (see public/boot.js). */
function remember(key: string, value: string): void {
  try {
    localStorage.setItem(`mq-panel.${key}`, value)
  } catch {
    // Private mode: the choice lasts until the tab closes.
  }
}

export function PrefsProvider({ children }: { children: ReactNode }) {
  const root = document.documentElement
  const [lang, setLang] = useState<Lang>(root.lang === 'en' ? 'en' : 'ar')
  const [theme, setTheme] = useState<Theme>(root.dataset.theme === 'light' ? 'light' : 'dark')

  useEffect(() => {
    root.lang = lang
    root.dir = lang === 'ar' ? 'rtl' : 'ltr'
  }, [root, lang])

  useEffect(() => {
    root.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0e1623' : '#ffffff')
  }, [root, theme])

  const prefs = useMemo<Prefs>(
    () => ({
      lang,
      setLang: (next) => {
        remember('lang', next)
        setLang(next)
      },
      theme,
      setTheme: (next) => {
        remember('theme', next)
        setTheme(next)
      },
      t: dictionaries[lang],
    }),
    [lang, theme],
  )
  return <PrefsContext.Provider value={prefs}>{children}</PrefsContext.Provider>
}
