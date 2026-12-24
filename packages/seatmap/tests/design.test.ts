import { describe, expect, it } from 'vitest';
import {
  defaultDesign,
  LIMITS,
  planStadium,
  shapeOf,
  suggestUse,
  type DesignProblem,
  type StadiumDesign,
  type Template,
  type TierDesign,
} from '../src/design';

const TEMPLATES: Template[] = ['rectangle', 'oval', 'round', 'horseshoe', 'opposite', 'single'];
const keysOf = (design: StadiumDesign) => planStadium(design).problems.map(({ key }) => key);
const problem = (design: StadiumDesign, key: DesignProblem['key']) => planStadium(design).problems.find((p) => p.key === key);

const oval = defaultDesign('oval');
const ringOf = (...tiers: [rows: number, blocks: number][]): StadiumDesign => ({
  ...oval,
  tiers: tiers.map(([rows, ring]): TierDesign => ({ rows, blocks: { ring } })),
});

describe('templates', () => {
  it.each(TEMPLATES)('%s starts from something that can be built', (template) => {
    expect(planStadium(defaultDesign(template)).problems).toEqual([]);
  });

  it('have the stands they are named after', () => {
    const stands = (design: StadiumDesign) => shapeOf(design).stands.map(({ id }) => id).join();
    expect(stands({ ...defaultDesign('rectangle'), corners: 'closed' })).toBe('e,se,s,sw,w,nw,n,ne');
    expect(stands({ ...defaultDesign('rectangle'), corners: 'open' })).toBe('e,s,w,n');
    expect(stands(defaultDesign('opposite'))).toBe('s,n');
    expect(stands(defaultDesign('single'))).toBe('n');
    for (const template of ['oval', 'round', 'horseshoe'] as const) expect(stands(defaultDesign(template))).toBe('ring');
  });

  it('are round where they say so, and open where they say so', () => {
    const [ring] = shapeOf(defaultDesign('round')).stands;
    expect(ring.edge).toMatchObject({ type: 'arc', span: null });
    expect(ring.edge.type === 'arc' && ring.edge.a === ring.edge.b).toBe(true);
    const [shoe] = shapeOf({ ...defaultDesign('horseshoe'), opening: 90 }).stands;
    expect(shoe.edge).toMatchObject({ span: [0.785398, 5.497787] });
  });

  it('never write a negative zero, which JSON does not know', () => {
    for (const template of TEMPLATES) {
      const shape = shapeOf(defaultDesign(template));
      expect(shape).toEqual(JSON.parse(JSON.stringify(shape)));
    }
  });
});

describe('limits', () => {
  const cases: [string, StadiumDesign, DesignProblem][] = [
    ['stands on the touchline', { ...oval, gap: 2 }, { key: 'gap', value: 2, limit: 4 }],
    ['stands far away', { ...oval, gap: 31 }, { key: 'gap', value: 31, limit: 30 }],
    ['a horseshoe hardly open', { ...defaultDesign('horseshoe'), opening: 59 }, { key: 'opening', value: 59, limit: 60 }],
    ['a horseshoe too open', { ...defaultDesign('horseshoe'), opening: 121 }, { key: 'opening', value: 121, limit: 120 }],
    ['no tier', ringOf(), { key: 'tiers', value: 0, limit: 1 }],
    ['five tiers', ringOf([5, 30], [5, 30], [5, 30], [5, 30], [5, 30]), { key: 'tiers', value: 5, limit: 4 }],
    ['two rows', ringOf([2, 30]), { key: 'rows', tier: 1, value: 2, limit: 3 }],
    ['41 rows', ringOf([20, 30], [41, 32]), { key: 'rows', tier: 2, value: 41, limit: 40 }],
    ['part of a row', ringOf([10.5, 30]), { key: 'rows', tier: 1, value: 10.5, limit: 3 }],
    ['fewer blocks than none', ringOf([10, -1]), { key: 'blocks', tier: 1, group: 'ring', value: -1, limit: 0 }],
    ['a tier without blocks', ringOf([10, 30], [10, 0]), { key: 'emptyTier', tier: 2, value: 0, limit: 1 }],
    [
      'too many blocks on a tier',
      {
        ...defaultDesign('rectangle'),
        gap: 30,
        tiers: [{ rows: 5, blocks: { side: 26, end: 16, corner: 5 } }],
      },
      { key: 'tierBlocks', tier: 1, value: 104, limit: 99 },
    ],
    ['too many blocks in all', ringOf([5, 61], [5, 61], [5, 61], [5, 61]), { key: 'totalBlocks', value: 244, limit: 240 }],
    ['blocks too narrow', ringOf([10, 99]), { key: 'rowShort', tier: 1, group: 'ring', value: 5, limit: 4 }],
    ['blocks too wide', ringOf([10, 12]), { key: 'rowLong', tier: 1, group: 'ring', value: 0, limit: 60 }],
    ['more seats than fit on a phone', ringOf([40, 30], [40, 40], [40, 50]), { key: 'seats', value: 0, limit: 80_000 }],
    ['a tier in the clouds', ringOf([40, 30], [40, 40], [40, 50], [40, 56]), { key: 'tooHigh', tier: 4, value: 0, limit: 60 }],
    ['a ring across the pitch', { ...oval, axes: { a: 60, b: 40 } }, { key: 'onPitch', value: 0, limit: 1 }],
    ['an endless ring', { ...oval, axes: { a: 201, b: 60 } }, { key: 'measures', value: 201, limit: 200 }],
    ['seats for giants', { ...oval, seating: { seatWidth: 0.9, aisle: 1.4 } }, { key: 'measures', value: 0.9, limit: 0.7 }],
  ];

  it.each(cases.filter(([name]) => name !== 'blocks too narrow'))('refuse %s', (_, design, expected) => {
    const found = problem(design, expected.key);
    expect(found).toMatchObject(expected.value === 0 && expected.key !== 'emptyTier' && expected.key !== 'tiers' ? { ...expected, value: found?.value } : expected);
  });

  it('refuse blocks too narrow for four seats', () => {
    const { problems } = planStadium({ ...defaultDesign('rectangle'), tiers: [{ rows: 8, blocks: { side: 7, end: 5, corner: 4 } }] });
    expect(problems).toEqual([{ key: 'rowShort', tier: 1, group: 'corner', value: 3, limit: 4 }]);
  });

  it('still give something to draw', () => {
    for (const [, design] of cases) {
      const { shape, map, blocks } = planStadium(design);
      expect(shape.tiers.length).toBeGreaterThan(0);
      expect(map.blocks).toHaveLength(blocks.length);
      expect(map.viewBox).not.toMatch(/NaN|Infinity/);
    }
    // As when a number has just been deleted from its field.
    const empty = planStadium({ ...oval, gap: NaN, tiers: [{ rows: NaN, blocks: { ring: NaN } }] });
    expect(keysOf({ ...oval, gap: NaN })).toEqual(['gap']);
    expect(empty.map.viewBox).not.toContain('NaN');
  });

  it('let the largest stadium through', () => {
    const { seatCount, problems } = planStadium(ringOf([28, 36], [20, 40], [24, 48]));
    expect(problems).toEqual([]);
    expect(seatCount).toBeGreaterThan(70_000);
    expect(seatCount).toBeLessThanOrEqual(LIMITS.seats.max);
  });
});

describe('suggested use', () => {
  it.each(TEMPLATES)('uses every category and treats both sides of %s alike', (template) => {
    const { shape, blocks } = planStadium(defaultDesign(template));
    for (let categories = 1; categories <= Math.min(LIMITS.categories.max, blocks.length); categories++) {
      const use = suggestUse(shape, categories);
      expect([...use.keys()]).toEqual(blocks.map(({ label }) => label));
      expect(new Set([...use.values()].map(({ category }) => category)).size).toBe(categories);
    }
  });

  it('puts the best seats on the halfway line of the lower tier', () => {
    const { shape, blocks } = planStadium(defaultDesign('opposite'));
    const use = suggestUse(shape, 4);
    expect(use.get('104')?.category).toBe(1);
    expect(use.get('111')?.category).toBe(1);
    const side = blocks.filter(({ stand, tier }) => stand === 's' && tier === 1).map(({ label }) => use.get(label)?.category);
    expect(side).toEqual([...side].reverse());
  });

  it('seats visiting supporters together at the top, behind a goal when there is a stand', () => {
    const awayOf = (template: Template) => {
      const { shape, blocks } = planStadium(defaultDesign(template));
      const use = suggestUse(shape, 4);
      return blocks.filter(({ label }) => use.get(label)?.away).map(({ stand, tier }) => `${stand}${tier}`);
    };
    expect(new Set(awayOf('rectangle')).has('e2')).toBe(true);
    expect(awayOf('opposite')).toHaveLength(1);
    for (const template of TEMPLATES) expect(awayOf(template).length).toBeGreaterThan(0);
  });
});
