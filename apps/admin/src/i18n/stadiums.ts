import type { Lang } from '../lib/format'
import { stadiums as ar } from './ar/stadiums'
import { stadiums as en } from './en/stadiums'

/** Apart from the dictionaries: only the pages of the stadiums need these, and the sign-in page would wait for them. */
export const stadiumTexts: Record<Lang, typeof ar> = { ar, en }
