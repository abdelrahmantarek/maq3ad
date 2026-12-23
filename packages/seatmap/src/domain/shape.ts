export interface TierConfig {
  id: number;
  rows: number;
  blocks: number;
  /** Horizontal distance from the bowl's inner edge to the first row (m). */
  innerOffset: number;
  /** Height of the first row (m). */
  baseY: number;
  rowDepth: number;
  rowRise: number;
  /** Block labels are labelBase + block number, e.g. 101..128. */
  labelBase: number;
}

/** Everything the seats of a stadium are generated from. */
export interface BowlShape {
  /** Semi-axes of the bowl's inner edge (m); x runs along the pitch length. */
  bowl: { a: number; b: number; seatWidth: number; aisle: number };
  tiers: TierConfig[];
}
