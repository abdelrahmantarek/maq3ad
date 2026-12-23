import type { Lang } from '../lib/format'
import { ar } from './ar'
import { en } from './en'

export type Dictionary = typeof ar

export const dictionaries: Record<Lang, Dictionary> = { ar, en }
