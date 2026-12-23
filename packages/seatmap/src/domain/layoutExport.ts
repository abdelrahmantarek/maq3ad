import { buildLayout, type Layout } from './layout';
import { hashString } from './rng';
import type { BowlShape } from './shape';

/**
 * The stadium as the server stores it: the bowl's shape, from which the seats are rebuilt,
 * and the resulting blocks and rows, against which a rebuilt layout is verified.
 * Seat `i` belongs to the block and the row whose ranges contain `i`.
 */
export interface StadiumLayout {
  key: string;
  version: string;
  seatCount: number;
  shape: BowlShape;
  blocks: {
    index: number;
    label: string;
    tier: number;
    category: number;
    seatStart: number;
    seatCount: number;
    /** [row number, first seat, seats in the row] */
    rows: [number, number, number][];
  }[];
}

export function toStadiumLayout(v: BowlShape & { id: string }, layout: Layout): StadiumLayout {
  const core = {
    key: v.id,
    seatCount: layout.seatCount,
    shape: { bowl: v.bowl, tiers: v.tiers },
    blocks: layout.blocks.map((b) => ({
      index: b.index,
      label: b.label,
      tier: b.tier,
      category: b.category,
      seatStart: b.seatStart,
      seatCount: b.seatCount,
      rows: b.rows.map((r): [number, number, number] => [r.row, r.seatStart, r.count]),
    })),
  };
  const version = `${core.seatCount.toString(36)}-${hashString(JSON.stringify(core)).toString(36)}`;
  return { key: core.key, version, seatCount: core.seatCount, shape: core.shape, blocks: core.blocks };
}

type StoredBlock = StadiumLayout['blocks'][number];

function sameBlock(a: StoredBlock, b: StoredBlock): boolean {
  return (
    a.index === b.index &&
    a.label === b.label &&
    a.tier === b.tier &&
    a.category === b.category &&
    a.seatStart === b.seatStart &&
    a.seatCount === b.seatCount &&
    a.rows.length === b.rows.length &&
    a.rows.every((row, r) => row.every((n, k) => n === b.rows[r][k]))
  );
}

/** The first difference between a rebuilt layout and the stored one, or null when they match. */
export function layoutMismatch(built: StadiumLayout, stored: StadiumLayout): string | null {
  if (built.seatCount !== stored.seatCount) return `seat count ${built.seatCount} != ${stored.seatCount}`;
  if (built.blocks.length !== stored.blocks.length) return `block count ${built.blocks.length} != ${stored.blocks.length}`;
  for (let i = 0; i < built.blocks.length; i++) {
    if (!sameBlock(built.blocks[i], stored.blocks[i])) return `block ${stored.blocks[i].label}`;
  }
  return null;
}

export class LayoutMismatchError extends Error {
  constructor(difference: string) {
    super(`The stadium built here is not the one seats are sold in: ${difference}`);
    this.name = 'LayoutMismatchError';
  }
}

/**
 * Rebuilds the seats of a stored stadium. Seats are sold by their index, so a
 * stadium that comes out differently must never be shown.
 */
export function rebuildLayout(stored: StadiumLayout): Layout {
  const layout = buildLayout(stored.shape);
  const difference = layoutMismatch(toStadiumLayout({ id: stored.key, ...stored.shape }, layout), stored);
  if (difference) throw new LayoutMismatchError(difference);
  return layout;
}
