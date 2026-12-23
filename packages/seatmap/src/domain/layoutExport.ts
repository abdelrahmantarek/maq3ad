import type { Venue } from '../config/venue';
import type { Layout } from './layout';
import { hashString } from './rng';

/**
 * The stadium as the server stores it: the bowl's shape, from which the seats are rebuilt,
 * and the resulting blocks and rows, against which a rebuilt layout is verified.
 * Seat `i` belongs to the block and the row whose ranges contain `i`.
 */
export interface StadiumLayout {
  key: string;
  version: string;
  seatCount: number;
  shape: { bowl: Venue['bowl']; tiers: Venue['tiers'] };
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

export function toStadiumLayout(v: Venue, layout: Layout): StadiumLayout {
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

/** The first difference between a rebuilt layout and the stored one, or null when they match. */
export function layoutMismatch(built: StadiumLayout, stored: StadiumLayout): string | null {
  if (built.seatCount !== stored.seatCount) return `seat count ${built.seatCount} != ${stored.seatCount}`;
  if (built.blocks.length !== stored.blocks.length) return `block count ${built.blocks.length} != ${stored.blocks.length}`;
  for (let i = 0; i < built.blocks.length; i++) {
    const a = built.blocks[i];
    const b = stored.blocks[i];
    if (JSON.stringify(a) !== JSON.stringify(b)) return `block ${b.label}`;
  }
  return null;
}
