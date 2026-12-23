import { describe, expect, it } from 'vitest';
import stored from '../layouts/grand-oasis.json';
import { venue } from '../src/config/venue';
import { buildLayout } from '../src/domain/layout';
import { layoutMismatch, LayoutMismatchError, rebuildLayout, toStadiumLayout, type StadiumLayout } from '../src/domain/layoutExport';

describe('stored stadium layout', () => {
  const built = toStadiumLayout(venue, buildLayout(venue));
  const file = stored as unknown as StadiumLayout;

  it('is exactly what the generator builds', () => {
    // The server sells seats by their index in this file: regenerate it whenever the bowl changes.
    expect(layoutMismatch(built, file)).toBeNull();
    expect(file.version).toBe(built.version);
    expect(file.shape).toEqual(built.shape);
  });

  it('covers every seat once, in order', () => {
    let next = 0;
    for (const block of file.blocks) {
      expect(block.seatStart).toBe(next);
      let inBlock = 0;
      for (const [, start, count] of block.rows) {
        expect(start).toBe(next);
        next += count;
        inBlock += count;
      }
      expect(block.seatCount).toBe(inBlock);
    }
    expect(next).toBe(file.seatCount);
  });

  it('reports the first difference', () => {
    const other: StadiumLayout = { ...file, blocks: file.blocks.map((b, i) => (i === 3 ? { ...b, category: 9 } : b)) };
    expect(layoutMismatch(other, file)).toBe(`block ${file.blocks[3].label}`);
  });

  it('is rebuilt from what the server sends, whatever the order of its keys', () => {
    const sent = JSON.parse(JSON.stringify(file)) as StadiumLayout;
    sent.blocks = sent.blocks.map(
      (block) => Object.fromEntries(Object.entries(block).reverse()) as unknown as StadiumLayout['blocks'][number],
    );
    const layout = rebuildLayout(sent);
    expect(layout.seatCount).toBe(file.seatCount);
    expect(layout.seatBlock[file.blocks[5].seatStart]).toBe(5);
  });

  it('is refused when the seats would come out differently', () => {
    const [first, ...rest] = file.shape.tiers;
    const other: StadiumLayout = { ...file, shape: { ...file.shape, tiers: [{ ...first, rows: first.rows + 1 }, ...rest] } };
    expect(() => rebuildLayout(other)).toThrow(LayoutMismatchError);
  });
});
