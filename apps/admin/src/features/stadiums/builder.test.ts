import { planStadium } from '@maq3ad/seatmap/design'
import { describe, expect, it } from 'vitest'
import { builder, categoryProblems, draftOf, heirOf, newBuilder, reachable, tally, usesOf, type BuilderAction, type BuilderState } from './builder'
import { firstCategories } from './categories'

const start = () => newBuilder(firstCategories())
const run = (state: BuilderState, ...actions: BuilderAction[]) => actions.reduce(builder, state)
const planOf = (state: BuilderState) => planStadium(state.design)
const usesNow = (state: BuilderState) => usesOf(state, planOf(state))
const paint = (labels: string[], id: number): BuilderAction => ({ type: 'paint', labels, brush: { kind: 'category', id } })

describe('the builder', () => {
  it('starts with a layout that can be saved as it is', () => {
    const state = start()
    const plan = planOf(state)
    const sums = tally(plan, usesNow(state))
    expect(plan.problems).toEqual([])
    expect(reachable(state, plan, sums)).toEqual(['template', 'size', 'categories', 'preview'])
    expect([...sums.values()].reduce((sum, t) => sum + t.seats, 0)).toBe(plan.seatCount)
  })

  it('lets the suggestion follow the shape until something is painted', () => {
    const state = start()
    const taller = run(state, { type: 'design', design: { ...state.design, tiers: [state.design.tiers[0]] } })
    expect(taller.use).toEqual({})
    expect(usesNow(taller).size).toBe(planOf(taller).blocks.length)

    const [first, second] = planOf(state).blocks.map((b) => b.label)
    const before = usesNow(state)
    const painted = run(state, paint([first], 3))
    expect(usesNow(painted).get(first)).toEqual({ category: 3 })
    expect(usesNow(painted).get(second)).toEqual(before.get(second))
    expect(Object.keys(painted.use)).toHaveLength(before.size)
  })

  it('keeps what was painted when the size changes and suggests only for new blocks', () => {
    const state = start()
    const first = planOf(state).blocks[0].label
    const { tiers } = state.design
    const smaller = { ...state.design, tiers: tiers.slice(0, 1) }
    const back = run(state, { type: 'paint', labels: [first], brush: { kind: 'closed' } }, { type: 'design', design: smaller }, { type: 'design', design: state.design })
    expect(usesNow(back).get(first)).toEqual({ category: 0 })
    expect(usesNow(back).size).toBe(planOf(state).blocks.length)
  })

  it('starts the categories again with another template, but not with the same one', () => {
    const state = run(start(), paint([planOf(start()).blocks[0].label], 2))
    expect(run(state, { type: 'template', template: state.design.template })).toBe(state)
    const oval = run(state, { type: 'template', template: 'oval' })
    expect(oval).toMatchObject({ use: {}, touched: false, design: { template: 'oval' }, categories: state.categories })
  })

  it('gives the blocks of a removed category to its neighbour and never its number to a new one', () => {
    const label = planOf(start()).blocks[0].label
    const state = run(start(), paint([label], 2), { type: 'removeCategory', id: 2 })
    expect(usesNow(state).get(label)).toEqual({ category: 1 })
    expect([...usesNow(state).values()].some((use) => use.category === 2)).toBe(false)
    const added = run(state, { type: 'addCategory', name: { ar: 'جديدة', en: 'New' }, color: '#000000' })
    expect(added.categories.map((c) => c.id)).toEqual([1, 3, 4])
    // Nothing moved into it by itself: the person had already painted.
    expect(categoryProblems(added, tally(planOf(added), usesNow(added))).unused.map((c) => c.id)).toEqual([4])
  })

  it('keeps the last category', () => {
    const one = run(start(), { type: 'removeCategory', id: 1 }, { type: 'removeCategory', id: 2 }, { type: 'removeCategory', id: 3 })
    expect(one.categories.map((c) => c.id)).toEqual([3])
    expect(heirOf(one.categories, 3)).toBeNull()
  })

  it('suggests with the numbers the categories have after one is removed', () => {
    const state = run(start(), { type: 'removeCategory', id: 1 })
    expect(state.touched).toBe(false)
    expect(new Set([...usesNow(state).values()].map((use) => use.category))).toEqual(new Set([2, 3]))
  })

  it('marks blocks for visiting supporters, takes the mark away again and never marks a closed one', () => {
    const [a, b, c] = planOf(start()).blocks.map((block) => block.label)
    const away: BuilderAction = { type: 'paint', labels: [a, b, c], brush: { kind: 'away' } }
    const closed = run(start(), { type: 'paint', labels: [c], brush: { kind: 'closed' } })
    const marked = run(closed, away)
    expect([a, b, c].map((label) => usesNow(marked).get(label)?.away)).toEqual([true, true, undefined])
    expect(usesNow(run(marked, paint([a], 3))).get(a)).toEqual({ category: 3, away: true })
    expect([a, b].map((label) => usesNow(run(marked, away)).get(label)?.away)).toEqual([undefined, undefined])
    expect(usesNow(run(marked, { type: 'paint', labels: [a], brush: { kind: 'closed' } })).get(a)).toEqual({ category: 0 })
  })

  it('stops at the categories while one has no name or no block', () => {
    const state = start()
    const all = planOf(state).blocks.map((b) => b.label)
    const steps = (s: BuilderState) => reachable(s, planOf(s), tally(planOf(s), usesNow(s)))
    expect(steps(run(state, paint(all, 1)))).not.toContain('preview')
    const nameless = { ...state.categories[0], name: { ar: ' ', en: 'One' } }
    expect(steps(run(state, { type: 'category', category: nameless }))).not.toContain('preview')
  })

  it('sends every block of the plan once, in order, with its use', () => {
    const state = run(start(), { type: 'paint', labels: [planOf(start()).blocks[1].label], brush: { kind: 'closed' } })
    const plan = planOf(state)
    const draft = draftOf(state, plan)
    expect(draft.blocks.map((b) => b.label)).toEqual(plan.blocks.map((b) => b.label))
    expect(draft.blocks[1]).toMatchObject({ category: 0 })
    expect(draft).toMatchObject({ design: state.design, shape: plan.shape })
  })
})
