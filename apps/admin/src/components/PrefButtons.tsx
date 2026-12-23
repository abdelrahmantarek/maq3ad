import { usePrefs } from '../lib/prefs'
import { IconButton } from './ui/Button'

export function PrefButtons() {
  const { lang, setLang, theme, setTheme, t } = usePrefs()
  const next = lang === 'ar' ? 'en' : 'ar'
  return (
    <>
      <button
        type="button"
        lang={next}
        aria-label={t.prefs.languageLabel}
        onClick={() => setLang(next)}
        className="min-h-11 rounded-lg px-2.5 text-sm font-medium text-ink-2 hover:bg-raised hover:text-ink"
      >
        {t.prefs.language}
      </button>
      <IconButton
        icon={theme === 'dark' ? 'sun' : 'moon'}
        label={theme === 'dark' ? t.prefs.light : t.prefs.dark}
        onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      />
    </>
  )
}
