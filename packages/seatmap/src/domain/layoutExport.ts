import { buildLayout, type Layout } from './layout';
import { hashString } from './rng';
import type { BowlShape, StandId, StandsShape } from './shape';
import { buildStands, outlineStands } from './stands';

/**
 * A bowl as the server stores it: its shape, from which the seats are rebuilt, and the
 * resulting blocks and rows, against which a rebuilt layout is verified.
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

/** A stadium made of stands as the server stores it; see "Stadium layouts" in docs/api-contract.md. */
export interface StadiumLayoutV2 {
  format: 2;
  key: string;
  /** Named by the server; everybody else treats it as an opaque text. */
  version: string;
  /** Closed seats included. */
  seatCount: number;
  shape: StandsShape;
  blocks: {
    index: number;
    label: string;
    tier: number;
    stand: StandId;
    /** 0 = closed: never offered, never sold. */
    category: number;
    /** Sold as usual, marked for visiting supporters. */
    away?: true;
    seatStart: number;
    seatCount: number;
    /** [row number, first seat, seats in the row] */
    rows: [number, number, number][];
  }[];
}

/** Any stadium the server may send. Other packages know this type as `StadiumLayout`. */
export type StoredLayout = StadiumLayout | StadiumLayoutV2;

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

/** The first way in which a stored stadium is not one that its own shape describes, or null. */
export function standsMismatch({ shape, blocks, seatCount }: StadiumLayoutV2): string | null {
  const outlines = outlineStands(shape);
  if (outlines.length !== blocks.length) return `block count ${outlines.length} != ${blocks.length}`;
  let next = 0;
  for (const { place, fits, straight } of outlines) {
    const { index, label, tier, stand } = place;
    const block = blocks[index];
    const start = next;
    if (block.index !== index || block.label !== label || block.tier !== tier || block.stand !== stand) return `block ${label}`;
    if (block.seatStart !== start || block.rows.length !== fits.length) return `block ${label}`;
    for (let r = 0; r < fits.length; r++) {
      const [row, seatStart, count] = block.rows[r];
      // The length of an arc is approximated, so there the server leaves a seat of tolerance.
      const fitting = straight ? count === fits[r] : count >= 1 && count <= fits[r] + 1;
      if (row !== r + 1 || seatStart !== next || !fitting) return `block ${label} row ${r + 1}`;
      next += count;
    }
    if (block.seatCount !== next - start) return `block ${label}`;
  }
  return next === seatCount ? null : `seat count ${next} != ${seatCount}`;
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
export function rebuildLayout(stored: StoredLayout): Layout {
  if ('format' in stored) {
    const difference = standsMismatch(stored);
    if (difference) throw new LayoutMismatchError(difference);
    return buildStands(
      stored.shape,
      stored.blocks.map(({ category, away, rows }) => ({ category, away, rows: rows.map(([, , count]) => count) })),
    );
  }
  const layout = buildLayout(stored.shape);
  const difference = layoutMismatch(toStadiumLayout({ id: stored.key, ...stored.shape }, layout), stored);
  if (difference) throw new LayoutMismatchError(difference);
  return layout;
}
