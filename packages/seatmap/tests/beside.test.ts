import { describe, expect, it } from 'vitest';
import { venue } from '../src/config/venue';
import { buildLayout, rowOf, type Layout } from '../src/domain/layout';
import { rebuildLayout } from '../src/domain/layoutExport';
import { runBeside, type Side } from '../src/ui/beside';
import { DESIGNS, draftOf, layoutOf } from './fixtures/build';

const layouts: [string, Layout][] = [
  ['grand-oasis', buildLayout(venue)],
  ...Object.entries(DESIGNS).map(([name, design]): [string, Layout] => [name, rebuildLayout(layoutOf('test', draftOf(design)))]),
];
const all = () => true;

/** How far one seat is to the right of another, for a visitor facing the pitch from the first. */
function toTheRight({ pos, rotY }: Layout, from: number, to: number): number {
  const [dx, dz] = [pos[to * 3] - pos[from * 3], pos[to * 3 + 2] - pos[from * 3 + 2]];
  const [ahead, side] = [Math.sin(rotY[from]), Math.cos(rotY[from])];
  return dz * ahead - dx * side;
}

describe('seats beside', () => {
  it.each(layouts)('are on the side they are asked for, in every block: %s', (_, layout) => {
    for (const block of layout.blocks) {
      const { seatStart, count } = block.rows[block.rows.length >> 1];
      const seat = seatStart + (count >> 1);
      for (const side of ['left', 'right'] as Side[]) {
        const [next] = runBeside(layout, all, [seat], side);
        expect(Math.abs(next - seat)).toBe(1);
        expect(Math.sign(toTheRight(layout, seat, next))).toBe(side === 'right' ? 1 : -1);
      }
    }
  });

  it('skips seats that are taken and stays in the row', () => {
    const [, layout] = layouts[0];
    const { seatStart, count } = layout.blocks[5].rows[3];
    const taken = new Set([seatStart + 6, seatStart + 7]);
    const free = (seat: number) => !taken.has(seat);
    const found = (['left', 'right'] as Side[]).map((side) => runBeside(layout, free, [seatStart + 5], side));
    expect(found).toContainEqual([seatStart + 8]);
    expect(found).toContainEqual([seatStart + 4]);
    const ends = (['left', 'right'] as Side[]).map((side) => runBeside(layout, all, [seatStart + count - 1], side));
    expect(ends).toContainEqual([]);
    for (const [seat] of ends.filter((run) => run.length > 0)) expect(rowOf(layout, seat).seatStart).toBe(seatStart);
  });

  it('moves a whole group and keeps it together', () => {
    const [, layout] = layouts[0];
    const { seatStart } = layout.blocks[5].rows[3];
    const free = (seat: number) => seat !== seatStart + 7;
    const found = (['left', 'right'] as Side[]).map((side) => runBeside(layout, free, [seatStart + 5, seatStart + 6], side));
    expect(found).toContainEqual([seatStart + 8, seatStart + 9]);
    expect(found).toContainEqual([seatStart + 4, seatStart + 5]);
  });
});
