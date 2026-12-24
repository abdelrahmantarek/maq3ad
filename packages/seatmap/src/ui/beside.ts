import { rowOf, type Available, type Layout } from '../domain/layout';

/** Sides of a visitor who sits in a seat and faces the pitch. */
export type Side = 'left' | 'right';

/** Whether seat numbers go up towards that side. */
function goesUp(layout: Layout, seat: number, side: Side): boolean {
  const { seatStart, count } = rowOf(layout, seat);
  const [a, b] = seat + 1 < seatStart + count ? [seat, seat + 1] : [seat - 1, seat];
  const [nx, nz] = layout.blocks[layout.seatBlock[seat]].normal;
  const along = (layout.pos[b * 3] - layout.pos[a * 3]) * nz - (layout.pos[b * 3 + 2] - layout.pos[a * 3 + 2]) * nx;
  return along > 0 === (side === 'right');
}

/** The nearest free seats of the same row on one side, as many next to each other as are looked from now. */
export function runBeside(layout: Layout, free: Available, group: readonly number[], side: Side): number[] {
  const { seatStart, count } = rowOf(layout, group[0]);
  if (count < 2) return [];
  const step = goesUp(layout, group[0], side) ? 1 : -1;
  const size = group.length;
  const end = seatStart + count - size;
  for (let first = group[0] + step; first >= seatStart && first <= end; first += step) {
    const run = Array.from({ length: size }, (_, i) => first + i);
    if (run.every(free)) return run;
  }
  return [];
}
