/**
 * Designing a stadium: from a template and a few numbers to blocks, seats and a map.
 * Plain arithmetic, without the picture and without a page, so it fits in any bundle.
 */
export {
  defaultDesign,
  designOf,
  draftLayout,
  groupsOf,
  LIMITS,
  planStadium,
  shapeOf,
  suggestUse,
  type BlockUse,
  type DesignProblem,
  type DesignProblemKey,
  type DraftBlock,
  type StadiumDesign,
  type StadiumPlan,
  type StandGroup,
  type Template,
  type TierDesign,
} from './domain/design';
export { isBowl, type BowlShape, type StadiumShape, type Stand, type StandId, type StandsShape, type StandTier } from './domain/shape';
export type { StadiumLayout, StadiumLayoutV1, StadiumLayoutV2 } from './core';
export { stadiumMap, type StadiumMap } from './domain/stadiumMap';
