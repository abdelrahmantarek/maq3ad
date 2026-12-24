import { stadiumTexts } from '../../i18n/stadiums'
import type { Category } from './builder'

/** Told apart by lightness as well as hue; the first four are those of the sample stadium. */
const colors = ['#f5c542', '#38bdf8', '#a78bfa', '#4ade80', '#fb7185', '#fb923c', '#e879f9', '#a3e635']

/** A name and a colour that no category has yet. */
export function freshCategory(taken: Omit<Category, 'id'>[]): Omit<Category, 'id'> {
  const names = stadiumTexts.ar.categoryNames
  const n = names.findIndex((name) => !taken.some((c) => c.name.ar === name))
  const color = colors.find((c) => !taken.some((other) => other.color === c)) ?? colors[0]
  return { name: n < 0 ? { ar: '', en: '' } : { ar: names[n], en: stadiumTexts.en.categoryNames[n] }, color }
}

export function firstCategories(count = 3): Omit<Category, 'id'>[] {
  const list: Omit<Category, 'id'>[] = []
  while (list.length < count) list.push(freshCategory(list))
  return list
}
