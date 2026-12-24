import {
  defaultDesign,
  designOf,
  isBowl,
  LIMITS,
  planStadium,
  suggestUse,
  type BlockUse,
  type StadiumDesign,
  type Template,
} from '@maq3ad/seatmap/design'
import type { Localized } from '../../lib/contract'
import type { PanelStadiumDetail, StadiumDraft } from './api'
import { namesComplete, type Names } from './names'

export const steps = ['template', 'size', 'categories', 'preview'] as const
export type Step = (typeof steps)[number]

export const templates: Template[] = ['rectangle', 'oval', 'round', 'horseshoe', 'opposite', 'single']

export type Category = StadiumDraft['categories'][number]
export type Plan = ReturnType<typeof planStadium>
export type Uses = Map<string, BlockUse>

export const MAX_CATEGORIES = LIMITS.categories.max

/** What of the builder is kept: the answers of the person, never what follows from them. */
export type BuilderState = Names & {
  design: StadiumDesign
  categories: Category[]
  /** By the name of the block. Read it through `usesOf`: until something is painted the suggestion decides. */
  use: Record<string, BlockUse>
  touched: boolean
  /** The number of a removed category is not given again, or its blocks would come back with another meaning. */
  nextId: number
}

/** What a press on a block does to it. */
export type Brush = { kind: 'category'; id: number } | { kind: 'closed' } | { kind: 'away' }

export type BuilderAction =
  | { type: 'names'; names: Names }
  | { type: 'template'; template: Template }
  | { type: 'design'; design: StadiumDesign }
  | { type: 'addCategory'; name: Localized; color: string }
  | { type: 'category'; category: Category }
  | { type: 'removeCategory'; id: number }
  | { type: 'paint'; labels: string[]; brush: Brush }
  | { type: 'suggest' }
  | { type: 'replace'; state: BuilderState }

export function newBuilder(categories: Omit<Category, 'id'>[]): BuilderState {
  return {
    name: { ar: '', en: '' },
    city: { ar: '', en: '' },
    design: defaultDesign('rectangle'),
    categories: categories.map((category, i) => ({ ...category, id: i + 1 })),
    use: {},
    touched: false,
    nextId: categories.length + 1,
  }
}

/** The builder as it was when the current layout was saved. */
export function builderOf(stadium: PanelStadiumDetail): BuilderState {
  const { layout } = stadium
  // A layout that came with the application has no design of its own; one is read from its shape.
  const design = stadium.design ?? (isBowl(layout.shape) ? designOf(layout.shape) : defaultDesign('rectangle'))
  return {
    name: stadium.name,
    city: stadium.city,
    design,
    categories: stadium.categories.map(({ id, name, color }) => ({ id, name, color })),
    use: Object.fromEntries(
      layout.blocks.map((b) => [b.label, 'away' in b && b.away ? { category: b.category, away: true as const } : { category: b.category }]),
    ),
    touched: true,
    nextId: Math.max(...stadium.categories.map((c) => c.id)) + 1,
  }
}

function suggested(state: Painting, plan: Plan): Uses {
  const uses: Uses = new Map()
  // The suggestion counts categories from 1; ours keep their numbers when one of them goes.
  for (const [label, use] of suggestUse(plan.shape, state.categories.length)) {
    uses.set(label, { ...use, category: state.categories[use.category - 1]?.id ?? 0 })
  }
  return uses
}

type Painting = Pick<BuilderState, 'categories' | 'use' | 'touched'>

/** What every block of the plan is used for. A block that is new to a painted plan takes the suggestion. */
export function usesOf(state: Painting, plan: Plan): Uses {
  const uses = suggested(state, plan)
  if (state.touched) {
    for (const { label } of plan.blocks) {
      const own = state.use[label]
      if (own) uses.set(label, own)
    }
  }
  return uses
}

/** From here on the person decides: what the suggestion says now is written down, so it cannot change under them. */
function settle(state: BuilderState): Record<string, BlockUse> {
  return { ...state.use, ...Object.fromEntries(usesOf(state, planStadium(state.design))) }
}

function painted(use: BlockUse, brush: Brush, away: boolean): BlockUse {
  if (brush.kind === 'closed') return { category: 0 }
  // Nobody sits in a closed block, visiting supporters neither.
  if (brush.kind === 'away') return use.category !== 0 && away ? { category: use.category, away: true } : { category: use.category }
  return use.away ? { category: brush.id, away: true } : { category: brush.id }
}

export function builder(state: BuilderState, action: BuilderAction): BuilderState {
  switch (action.type) {
    case 'names':
      return { ...state, ...action.names }
    case 'template':
      // Block 101 of another template is somewhere else, so nothing painted is carried over.
      return action.template === state.design.template
        ? state
        : { ...state, design: defaultDesign(action.template), use: {}, touched: false }
    case 'design':
      return { ...state, design: action.design }
    case 'addCategory': {
      if (state.categories.length >= MAX_CATEGORIES) return state
      const { name, color } = action
      const use = state.touched ? settle(state) : state.use
      return { ...state, use, categories: [...state.categories, { id: state.nextId, name, color }], nextId: state.nextId + 1 }
    }
    case 'category':
      return { ...state, categories: state.categories.map((c) => (c.id === action.category.id ? action.category : c)) }
    case 'removeCategory': {
      const heir = heirOf(state.categories, action.id)
      if (!heir) return state
      const use = state.touched
        ? Object.fromEntries(
            Object.entries(settle(state)).map(([label, u]) => [label, u.category === action.id ? { ...u, category: heir.id } : u]),
          )
        : state.use
      return { ...state, use, categories: state.categories.filter((c) => c.id !== action.id) }
    }
    case 'paint': {
      const use = settle(state)
      const targets = action.labels.filter((label) => use[label])
      // Pressing blocks that all have the mark takes it away again.
      const away = targets.some((label) => use[label].category !== 0 && !use[label].away)
      for (const label of targets) use[label] = painted(use[label], action.brush, away)
      return { ...state, use, touched: true }
    }
    case 'suggest':
      return { ...state, use: {}, touched: false }
    case 'replace':
      return action.state
  }
}

/** The category that takes the blocks of one that is removed: the one before it, or the next. */
export function heirOf(categories: Category[], id: number): Category | null {
  const at = categories.findIndex((c) => c.id === id)
  return at < 0 || categories.length < 2 ? null : (categories[at - 1] ?? categories[at + 1])
}

/** A design that cannot be built may leave rows without room for a single seat. */
export const seatsIn = (rows: number[]) => rows.reduce((sum, n) => sum + Math.max(0, n), 0)

export type Tally = { blocks: number; seats: number }

/** Seats and blocks of every category; 0 are the closed ones. */
export function tally(plan: Plan, uses: Uses): Map<number, Tally> {
  const sums = new Map<number, Tally>()
  for (const block of plan.blocks) {
    const id = uses.get(block.label)?.category ?? 0
    const sum = sums.get(id) ?? { blocks: 0, seats: 0 }
    sums.set(id, { blocks: sum.blocks + 1, seats: sum.seats + seatsIn(block.rows) })
  }
  return sums
}

/** The categories the server would refuse: without a name in both languages, or without a block. */
export function categoryProblems(state: BuilderState, sums: Map<number, Tally>) {
  return {
    unnamed: state.categories.filter((c) => !c.name.ar.trim() || !c.name.en.trim()),
    unused: state.categories.filter((c) => !sums.has(c.id)),
  }
}

/** The steps that can be opened: each needs the ones before it to be right. */
export function reachable(state: BuilderState, plan: Plan, sums: Map<number, Tally>): Step[] {
  if (plan.problems.length > 0) return ['template', 'size']
  const { unnamed, unused } = categoryProblems(state, sums)
  return unnamed.length + unused.length > 0 ? ['template', 'size', 'categories'] : [...steps]
}

export const canSave = (state: BuilderState, open: Step[]) => open.includes('preview') && namesComplete(state)

export const blocksOf = (plan: Plan, uses: Uses) => plan.blocks.map((block) => ({ ...block, ...(uses.get(block.label) ?? { category: 0 }) }))

/** What is sent. The server numbers the seats and names the version itself. */
export function draftOf(state: BuilderState, plan: Plan): StadiumDraft {
  return {
    shape: plan.shape,
    design: state.design,
    categories: state.categories.map(({ id, name, color }) => ({ id, name: { ar: name.ar.trim(), en: name.en.trim() }, color })),
    blocks: blocksOf(plan, usesOf(state, plan)),
  }
}
