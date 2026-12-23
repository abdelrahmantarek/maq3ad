import type { Localized } from '../../lib/contract'
import type { PanelMatch } from './api'

export const matchTitle = (m: Pick<PanelMatch, 'home' | 'away'>): Localized => ({
  ar: `${m.home.name.ar} × ${m.away.name.ar}`,
  en: `${m.home.name.en} v ${m.away.name.en}`,
})
