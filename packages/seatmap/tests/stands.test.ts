import { describe, expect, it } from 'vitest';
import stored from '../layouts/grand-oasis.json';
import { venue } from '../src/config/venue';
import { designOf, draftLayout, planStadium, shapeOf, stadiumMap, type StadiumDesign } from '../src/design';
import { arcLengthAt, buildEllipseTable, pointAtArc } from '../src/domain/geometry';
import { buildLayout, findSeatIndex, seatId, type Layout } from '../src/domain/layout';
import { LayoutMismatchError, rebuildLayout, type StadiumLayoutV2, type StoredLayout } from '../src/domain/layoutExport';
import { PITCH } from '../src/domain/shape';
import { DESIGNS, draftOf, layoutOf } from './fixtures/build';
import { broken } from './fixtures/contract';

/** Distance between the two closest seats, looking only at seats near each other. */
function closestSeats({ pos, seatCount }: Layout): number {
  const cells = new Map<string, number[]>();
  const cell = (n: number) => Math.floor(n / 1.2);
  let closest = Infinity;
  for (let i = 0; i < seatCount; i++) {
    const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    const [cx, cz] = [cell(x), cell(z)];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        for (const j of cells.get(`${cx + dx},${cz + dz}`) ?? []) {
          closest = Math.min(closest, Math.hypot(x - pos[j * 3], y - pos[j * 3 + 1], z - pos[j * 3 + 2]));
        }
      }
    }
    const key = `${cx},${cz}`;
    const here = cells.get(key);
    if (here) here.push(i);
    else cells.set(key, [i]);
  }
  return closest;
}

const clamp = (n: number, half: number) => Math.min(half, Math.max(-half, n));

/** Seats that sit on the pitch, or that don't look at the closest point of it. */
function seatsFacingAway({ pos, rotY, seatCount }: Layout): number {
  let wrong = 0;
  for (let i = 0; i < seatCount; i++) {
    const [x, z] = [pos[i * 3], pos[i * 3 + 2]];
    const [dx, dz] = [clamp(x, PITCH.length / 2) - x, clamp(z, PITCH.width / 2) - z];
    const distance = Math.hypot(dx, dz);
    if (distance < 2 || (Math.sin(rotY[i]) * dx + Math.cos(rotY[i]) * dz) / distance < 0.5) wrong++;
  }
  return wrong;
}

const withTiers = (design: StadiumDesign, rows: number, count: number, blocks: number): StadiumDesign => ({
  ...design,
  tiers: Array.from({ length: count }, () => ({ rows, blocks: { ring: blocks, side: blocks, end: blocks, corner: blocks } })),
});

const DESIGNED: [string, StadiumDesign][] = [
  ...Object.entries(DESIGNS),
  ['tight rectangle', { ...DESIGNS['rectangle-closed'], gap: 4 }],
  ['wide rectangle', { ...DESIGNS['rectangle-closed'], gap: 30, tiers: [{ rows: 10, blocks: { side: 6, end: 5, corner: 2 } }] }],
  ['narrow horseshoe', { ...DESIGNS.horseshoe, opening: 60 }],
  ['wide horseshoe', { ...DESIGNS.horseshoe, opening: 120, tiers: [{ rows: 12, blocks: { ring: 18 } }] }],
  ['four tiers', withTiers(DESIGNS.opposite, 12, 4, 7)],
];

describe.each(DESIGNED)('a stadium: %s', (_, design) => {
  const draft = draftOf(design);
  const document = layoutOf('test', draft);
  const layout = rebuildLayout(document);

  it('can be built and is accepted by the API', () => {
    expect(planStadium(design).problems).toEqual([]);
    expect(broken(draft)).toEqual([]);
  });

  it('gives every seat its own place, facing the pitch', () => {
    // Along an arc the width is measured on the curve, so the straight line is a hair shorter.
    expect(closestSeats(layout)).toBeGreaterThan(document.shape.seatWidth * 0.995);
    expect(seatsFacingAway(layout)).toBe(0);
  });

  it('numbers the seats block by block and row by row', () => {
    expect(layout.seatCount).toBe(planStadium(design).seatCount);
    let next = 0;
    for (const block of layout.blocks) {
      expect(block.seatStart).toBe(next);
      for (const { seatStart, count } of block.rows) {
        expect(seatStart).toBe(next);
        next += count;
      }
    }
    expect(next).toBe(layout.seatCount);
    for (let i = 0; i < layout.seatCount; i += 97) expect(findSeatIndex(layout, seatId(layout, i))).toBe(i);
  });

  it('outlines each block around its own seats', () => {
    const { shape } = document;
    for (const block of layout.blocks) {
      const centre = block.at((block.innerOffset + block.outerOffset) / 2, 0.5);
      expect(Math.hypot(centre.x - block.center[0], centre.z - block.center[2])).toBeLessThan(1.5);
      for (const { seatStart, count } of [block.rows[0], block.rows[block.rows.length - 1]]) {
        const row = layout.seatRow[seatStart];
        const { innerOffset, rowDepth } = shape.tiers[block.tier - 1];
        const offset = innerOffset + (row - 0.5) * rowDepth;
        // The first and the last seat of a row are half an aisle and half a seat away from the ends.
        for (const [seat, u] of [[seatStart, 0], [seatStart + count - 1, 1]]) {
          const end = block.at(offset, u);
          expect(Math.hypot(end.x - layout.pos[seat * 3], end.z - layout.pos[seat * 3 + 2])).toBeLessThan(shape.aisle / 2 + shape.seatWidth);
        }
      }
    }
  });

  it('comes back the same from the server', () => {
    const again = rebuildLayout(JSON.parse(JSON.stringify(document)) as StoredLayout);
    expect(again.pos).toEqual(layout.pos);
    expect(again.rotY).toEqual(layout.rotY);
    expect(again.blocks.map(({ label, category, away, rows }) => [label, category, away, rows])).toEqual(
      layout.blocks.map(({ label, category, away, rows }) => [label, category, away, rows]),
    );
  });

  it('is drawn from above with every block inside the picture', () => {
    const map = stadiumMap(document);
    expect(map.blocks.map(({ label }) => label)).toEqual(document.blocks.map(({ label }) => label));
    expect(map.blocks.map(({ points }) => points)).toEqual(planStadium(design).map.blocks.map(({ points }) => points));
    const [x, y, width, height] = map.viewBox.split(' ').map(Number);
    expect([x <= -52.5, y <= -34, x + width >= 52.5, y + height >= 34]).toEqual([true, true, true, true]);
    for (const { points } of map.blocks) {
      for (const point of points.split(' ')) {
        const [px, py] = point.split(',').map(Number);
        expect(px >= x && px <= x + width && py >= y && py <= y + height).toBe(true);
      }
    }
  });
});

describe('grand-oasis as a design', () => {
  const shape = shapeOf(designOf(venue));
  const { blocks, problems } = planStadium(designOf(venue));
  const bowl = buildLayout(venue);

  it('keeps every block, row and seat where it is', () => {
    expect(problems).toEqual([]);
    const layout = rebuildLayout(draftLayout('grand-oasis', shape, blocks.map((block) => ({ ...block, category: 1 }))));
    expect(layout.blocks.map(({ label, rows }) => [label, rows])).toEqual(bowl.blocks.map(({ label, rows }) => [label, rows]));
    expect(layout.pos).toEqual(bowl.pos);
    expect(layout.rotY).toEqual(bowl.rotY);
    expect(layout.blocks.map(({ center, normal }) => [center, normal])).toEqual(bowl.blocks.map(({ center, normal }) => [center, normal]));
  });

  it('makes room when the lower tier grows, and no more than needed', () => {
    const design = designOf(venue);
    design.tiers[0].rows = 30;
    const [first, second, third] = planStadium(design).shape.tiers;
    expect(first).toMatchObject({ innerOffset: 0, baseY: 1.2, rows: 30 });
    expect(second.innerOffset).toBeGreaterThan(30 * 0.82);
    expect(second.baseY).toBeGreaterThan(1.2 + 30 * 0.36);
    expect(third.innerOffset).toBeGreaterThan(second.innerOffset + 14 * 0.82);
    expect(planStadium(design).problems).toEqual([]);
  });
});

describe('a stored stadium that does not fit its shape', () => {
  const good = layoutOf('test', draftOf(DESIGNS['rectangle-closed']));
  const changed = (change: (copy: StadiumLayoutV2) => void) => {
    const copy = structuredClone(good);
    change(copy);
    return () => rebuildLayout(copy);
  };
  const firstOf = (stand: string) => good.blocks.findIndex((block) => block.stand === stand);

  /** Gives a row `by` more seats and moves everything behind it along. */
  const resize = (copy: StadiumLayoutV2, index: number, by: number) => {
    copy.seatCount += by;
    copy.blocks[index].seatCount += by;
    copy.blocks[index].rows[0][2] += by;
    copy.blocks.forEach((block, i) => {
      if (i > index) block.seatStart += by;
      block.rows.forEach((row, r) => {
        if (i > index || (i === index && r > 0)) row[1] += by;
      });
    });
  };

  it.each([
    ['another number of seats', (c: StadiumLayoutV2) => void c.seatCount++],
    ['a missing block', (c: StadiumLayoutV2) => void c.blocks.pop()],
    ['another name', (c: StadiumLayoutV2) => void (c.blocks[4].label = '999')],
    ['another stand', (c: StadiumLayoutV2) => void (c.blocks[0].stand = 'w')],
    ['a gap between rows', (c: StadiumLayoutV2) => void c.blocks[2].rows[3][1]++],
    ['a missing row', (c: StadiumLayoutV2) => void c.blocks[2].rows.pop()],
    ['another shape', (c: StadiumLayoutV2) => void (c.shape.aisle = 2.2)],
    ['one seat more on a line', (c: StadiumLayoutV2) => resize(c, firstOf('s'), 1)],
    ['one seat less on a line', (c: StadiumLayoutV2) => resize(c, firstOf('s'), -1)],
    ['two seats more on an arc', (c: StadiumLayoutV2) => resize(c, firstOf('se'), 2)],
  ])('is refused: %s', (_, change) => {
    expect(changed(change)).toThrow(LayoutMismatchError);
  });

  it.each([1, -1])('is shown with the stored rows when an arc was measured differently (%i)', (by) => {
    const layout = changed((copy) => resize(copy, firstOf('se'), by))();
    expect(layout.seatCount).toBe(good.seatCount + by);
    expect(layout.blocks[firstOf('se')].rows[0].count).toBe(good.blocks[firstOf('se')].rows[0][2] + by);
  });

  it('is still the old file for a bowl', () => {
    expect(rebuildLayout(stored as unknown as StoredLayout).seatCount).toBe(55668);
  });
});

describe('part of an ellipse', () => {
  const table = buildEllipseTable(74, 54);

  it('is measured the same way there and back', () => {
    for (const t of [0, 0.4, 1.7, Math.PI, 5.9]) expect(pointAtArc(table, arcLengthAt(table, t)).t).toBeCloseTo(t, 9);
    expect(arcLengthAt(table, Math.PI * 2)).toBeCloseTo(table.length, 9);
    expect(arcLengthAt(table, -Math.PI / 2)).toBeCloseTo(-table.length / 4, 6);
  });
});
