import { arcLengthAt, buildEllipseTable, ellipsePoint, pointAtArc } from './geometry';
import type { Block, Layout, PlanPoint, RowInfo } from './layout';
import type { ArcEdge, LineEdge, Stand, StandsShape, StandTier } from './shape';

/** How much narrower than its seats a block is outlined, on each side, so that neighbours stand apart (m). */
const OUTLINE_GAP = 0.2;

const lerp = (from: number, to: number, f: number) => from + (to - from) * f;

/** One row of a stand from above, measured along the row. */
interface Curve {
  length: number;
  at(s: number): PlanPoint;
  /** The same place as `pointOn` takes it: metres along a line, the ellipse parameter of an arc. */
  param(s: number): number;
}

/** A place on an edge, or `offset` metres behind it. */
function pointOn(edge: LineEdge | ArcEdge, param: number, offset: number): PlanPoint {
  if (edge.type === 'arc') {
    const { x, z, nx, nz } = ellipsePoint(edge.a + offset, edge.b + offset, param);
    return { x: x + edge.cx, z: z + edge.cz, nx, nz };
  }
  const { x, z, nx, nz, length } = edge;
  // Seats are numbered in the direction in which t grows on an arc.
  const along = param - length / 2;
  return { x: x - nz * along + nx * offset, z: z + nx * along + nz * offset, nx, nz };
}

function curveOf(edge: LineEdge | ArcEdge, offset: number): Curve {
  if (edge.type === 'line') return { length: edge.length, at: (s) => pointOn(edge, s, offset), param: (s) => s };
  const { cx, cz, span } = edge;
  const table = buildEllipseTable(edge.a + offset, edge.b + offset);
  const start = span ? arcLengthAt(table, span[0]) : 0;
  return {
    length: span ? arcLengthAt(table, span[1]) - start : table.length,
    at(s) {
      const { x, z, nx, nz } = pointAtArc(table, start + s);
      return { x: x + cx, z: z + cz, nx, nz };
    },
    param: (s) => pointAtArc(table, start + s).t + Math.floor((start + s) / table.length) * Math.PI * 2,
  };
}

/** How much longer an edge is at one offset than at another. */
const widening = (edge: LineEdge | ArcEdge, from: number, to: number): number =>
  edge.type === 'line' ? 1 : (edge.a + edge.b + 2 * to) / (edge.a + edge.b + 2 * from);

/** Seats that fit in a block's share of a row. The server counts them the same way. */
export const seatsThatFit = (length: number, blocks: number, { aisle, seatWidth }: StandsShape): number =>
  Math.floor((length / blocks - aisle) / seatWidth);

/** One tier of one stand. */
interface Section {
  tier: StandTier;
  stand: Stand;
  blocks: number;
  /** One per row. */
  curves: Curve[];
}

function sectionsOf({ tiers, stands }: StandsShape): Section[] {
  return tiers.flatMap((tier, k) =>
    stands
      .filter((stand) => stand.blocks[k] > 0)
      .map((stand) => ({
        tier,
        stand,
        blocks: stand.blocks[k],
        curves: Array.from({ length: tier.rows }, (_, r) => curveOf(stand.edge, tier.innerOffset + (r + 0.5) * tier.rowDepth)),
      })),
  );
}

/** A block without its seats and their use. */
export type BlockPlace = Omit<Block, 'category' | 'away' | 'seatStart' | 'seatCount' | 'rows'>;

export interface BlockOutline {
  place: BlockPlace;
  /** How many seats fit in each of its rows. */
  fits: number[];
  /** Whether the length of its rows is exact, or approximated along an arc. */
  straight: boolean;
}

function outlinesOf(shape: StandsShape, sections: Section[]): BlockOutline[] {
  const outlines: BlockOutline[] = [];
  const named = new Map<number, number>();
  for (const { tier, stand, blocks, curves } of sections) {
    const fits = curves.map((curve) => seatsThatFit(curve.length, blocks, shape));
    const mid = curves[tier.rows >> 1];
    const span = curves[0].length / blocks;
    const frontRow = tier.innerOffset + 0.5 * tier.rowDepth;
    const backRow = frontRow + (tier.rows - 1) * tier.rowDepth;
    // Blocks share every row evenly, and the rows of an ellipse are not alike: a block's sides
    // go from its place in the first row to its place in the last one.
    const [front, back] = [curves[0], curves[tier.rows - 1]].map((curve) => {
      const ends = Array.from({ length: blocks + 1 }, (_, i) => curve.param((i * curve.length) / blocks));
      return (spot: number) => {
        const i = Math.min(blocks - 1, Math.floor(spot));
        return lerp(ends[i], ends[i + 1], spot - i);
      };
    });
    const yMax = tier.baseY + (tier.rows - 1) * tier.rowRise;
    for (let i = 0; i < blocks; i++) {
      const n = (named.get(tier.id) ?? 0) + 1;
      named.set(tier.id, n);
      const centre = mid.at((i + 0.5) * (mid.length / blocks));
      const place: BlockPlace = {
        index: outlines.length,
        tier: tier.id,
        stand: stand.id,
        label: String(tier.id * 100 + n),
        at: (offset, u) => pointOn(stand.edge, lerp(front(i + u), back(i + u), (offset - frontRow) / (backRow - frontRow)), offset),
        margin: (offset) => Math.min(0.25, (shape.aisle / 2 + OUTLINE_GAP) / (span * widening(stand.edge, frontRow, offset))),
        center: [centre.x, (tier.baseY + yMax) / 2, centre.z],
        normal: [centre.nx, centre.nz],
        innerOffset: tier.innerOffset,
        outerOffset: tier.innerOffset + tier.rows * tier.rowDepth,
        yMin: tier.baseY,
        yMax,
      };
      outlines.push({ place, fits, straight: stand.edge.type === 'line' });
    }
  }
  return outlines;
}

/** Every block of a stadium, without placing a single seat: quick enough for every keystroke. */
export const outlineStands = (shape: StandsShape): BlockOutline[] => outlinesOf(shape, sectionsOf(shape));

/**
 * Places the seats, `rows[r]` of them in row r of each block. The numbers come from the stored
 * stadium and not from this browser's own arithmetic, so everybody sees the same seats.
 */
export function buildStands(
  shape: StandsShape,
  uses: readonly { category: number; away?: boolean; rows: readonly number[] }[],
): Layout {
  const sections = sectionsOf(shape);
  const outlines = outlinesOf(shape, sections);
  const seatCount = uses.reduce((sum, { rows }) => rows.reduce((n, count) => n + count, sum), 0);
  const layout: Layout = {
    blocks: [],
    seatCount,
    pos: new Float32Array(seatCount * 3),
    rotY: new Float32Array(seatCount),
    seatBlock: new Uint16Array(seatCount),
    seatRow: new Uint8Array(seatCount),
    seatNum: new Uint8Array(seatCount),
  };
  let seat = 0;
  for (const { tier, blocks, curves } of sections) {
    for (let i = 0; i < blocks; i++) {
      const { place } = outlines[layout.blocks.length];
      const { category, away, rows: counts } = uses[place.index];
      const seatStart = seat;
      const rows: RowInfo[] = [];
      curves.forEach((curve, r) => {
        const span = curve.length / blocks;
        const usable = span - shape.aisle;
        const count = counts[r];
        const pitch = usable / count;
        const s0 = i * span + shape.aisle / 2;
        const y = tier.baseY + r * tier.rowRise;
        rows.push({ row: r + 1, seatStart: seat, count });
        for (let j = 0; j < count; j++, seat++) {
          const p = curve.at(s0 + (j + 0.5) * pitch);
          layout.pos[seat * 3] = p.x;
          layout.pos[seat * 3 + 1] = y;
          layout.pos[seat * 3 + 2] = p.z;
          layout.rotY[seat] = Math.atan2(-p.nx, -p.nz);
          layout.seatBlock[seat] = place.index;
          layout.seatRow[seat] = r + 1;
          layout.seatNum[seat] = j + 1;
        }
      });
      layout.blocks.push({ ...place, category, away: away === true, seatStart, seatCount: seat - seatStart, rows });
    }
  }
  return layout;
}
