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

/** Side of the pitch a stand is on: `e` is +x, `s` is +z. A ring goes all the way round, or nearly. */
export type StandId = 'ring' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw' | 'n' | 'ne';

/** A straight stand. */
export interface LineEdge {
  type: 'line';
  /** Middle of the inner edge (m). */
  x: number;
  z: number;
  /** Outward normal along an axis: one is 1 or -1, the other 0. */
  nx: number;
  nz: number;
  length: number;
}

/** A ring, a horseshoe or a round corner. */
export interface ArcEdge {
  type: 'arc';
  cx: number;
  cz: number;
  /** Semi-axes of the inner edge; equal for a circle (m). */
  a: number;
  b: number;
  /** Ellipse parameters t0 < t1 (rad); null is a full ring. */
  span: [number, number] | null;
}

export interface StandTier {
  /** 1 to 4, from the pitch outwards. */
  id: number;
  rows: number;
  /** Horizontal distance from the stand's inner edge to the first row (m). */
  innerOffset: number;
  /** Height of the first row (m). */
  baseY: number;
  rowDepth: number;
  rowRise: number;
}

export interface Stand {
  id: StandId;
  edge: LineEdge | ArcEdge;
  /** Blocks per tier, in the order of the tiers; 0 = no such tier here. */
  blocks: number[];
}

/** A stadium made of separate stands; see "Stadium layouts" in docs/api-contract.md. */
export interface StandsShape {
  kind: 'stands';
  seatWidth: number;
  aisle: number;
  tiers: StandTier[];
  /** In the order e, se, s, sw, w, nw, n, ne; a ring stands alone. */
  stands: Stand[];
}

export type StadiumShape = BowlShape | StandsShape;

export const isBowl = (shape: StadiumShape): shape is BowlShape => 'bowl' in shape;

/** Width of a seat and of the aisle between two blocks (m). */
export const seatingOf = (shape: StadiumShape): { seatWidth: number; aisle: number } =>
  isBowl(shape) ? shape.bowl : shape;

/** The lines of the pitch (m), around the centre spot. */
export const PITCH = { length: 105, width: 68 };
