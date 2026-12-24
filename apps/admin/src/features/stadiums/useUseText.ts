import type { BlockUse } from '@maq3ad/seatmap/design'
import type { Category } from './builder'
import { useStadiumText } from './useStadiumText'

/** What a block is used for, in words. */
export function useUseText(categories: Category[]) {
  const { s, of, join } = useStadiumText()
  const nameOf = (category: Category) => of(category.name).trim() || s.categoryNames[categories.indexOf(category)]
  return (use: BlockUse | undefined) => {
    const category = categories.find((c) => c.id === use?.category)
    return category ? join(nameOf(category), use?.away && s.map.away) : s.map.closed
  }
}
