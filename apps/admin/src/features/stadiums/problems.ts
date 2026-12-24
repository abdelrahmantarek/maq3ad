import { categoryProblems, type BuilderState, type Plan, type Step, type Tally } from './builder'
import type { DesignProblem } from '@maq3ad/seatmap/design'
import type { StadiumText } from './useStadiumText'

/** Why the step after this one cannot be opened, in words. */
export function problemsOf(step: Step, state: BuilderState, plan: Plan, sums: Map<number, Tally>, text: StadiumText): string[] {
  const { s, of, fill, join } = text
  // From the template there is always a way on to the sizes, where these can be put right.
  if (step === 'size') return [...new Set(plan.problems.map((p) => inWords(p, text)))]
  if (step !== 'categories') return []
  const { unnamed, unused } = categoryProblems(state, sums)
  const names = unused.map((c) => of(c.name).trim() || s.categoryNames[state.categories.indexOf(c)])
  return [
    ...(unnamed.length > 0 ? [s.builder.categories.unnamed] : []),
    ...(unused.length > 0 ? [fill(s.builder.categories.unused, { names: join(...names) })] : []),
  ]
}

function inWords({ key, tier, group, limit }: DesignProblem, { s, fill, number }: StadiumText): string {
  const { problems, groups } = s.builder.size
  const about = fill(problems[key], { limit: number(limit), group: group ? groups[group] : '' })
  return tier ? `${s.tiers[tier - 1]}: ${about}` : about
}
