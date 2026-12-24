import type { BlockPlace } from './stands';
import { outlineStands } from './stands';
import type { StadiumLayoutV2 } from './layoutExport';
import { hashString } from './rng';
import { PITCH, type BowlShape, type LineEdge, type Stand, type StandId, type StandsShape, type StandTier } from './shape';
import { mapOf, type StadiumMap } from './stadiumMap';
import { viewScore } from './viewScore';

export type Template = 'rectangle' | 'oval' | 'round' | 'horseshoe' | 'opposite' | 'single';

/** Stands that always get the same number of blocks: the long sides, behind the goals, the corners. */
export type StandGroup = 'ring' | 'side' | 'end' | 'corner';

export interface TierDesign {
  rows: number;
  /** Blocks in each stand of a group; none for a group that has no such tier. */
  blocks: Partial<Record<StandGroup, number>>;
  /** Measures of a tier that existed before. It moves back or up only when the tier in front needs the room. */
  fixed?: Pick<StandTier, 'innerOffset' | 'baseY' | 'rowDepth' | 'rowRise'>;
}

/** What staff decide about a stadium. Everything else follows from it. */
export interface StadiumDesign {
  template: Template;
  /** Rectangle only. */
  corners?: 'open' | 'closed';
  /** Horseshoe only: how wide it is open towards +x, in degrees of the ellipse's parameter. */
  opening?: number;
  /** The least room between the lines of the pitch and the stands (m). */
  gap: number;
  /** From the pitch outwards. */
  tiers: TierDesign[];
  /** Exact inner edge of a ring, instead of the one that follows from `gap`. */
  axes?: { a: number; b: number };
  /** Exact width of seats and aisles, when they are not the usual ones (m). */
  seating?: { seatWidth: number; aisle: number };
}

/** What a block is sold as. Category 0 is closed: never offered, never sold. */
export interface BlockUse {
  category: number;
  /** Sold as usual, marked for visiting supporters. */
  away?: true;
}

export interface DraftBlock extends BlockUse {
  stand: StandId;
  tier: number;
  label: string;
  /** Seats per row, from the first row. */
  rows: number[];
}

/** What the server accepts, and a little less where the drawing needs it. */
export const LIMITS = {
  gap: { min: 4, max: 30 },
  opening: { min: 60, max: 120 },
  tiers: { min: 1, max: 4 },
  rows: { min: 3, max: 40 },
  rowDepth: { min: 0.7, max: 1.2 },
  rowRise: { min: 0.2, max: 0.8 },
  /** Height of the first row of a tier (m). */
  baseY: { min: 0, max: 60 },
  /** From a stand's inner edge to the first row of a tier (m). */
  innerOffset: { min: 0, max: 200 },
  seatWidth: { min: 0.45, max: 0.7 },
  aisle: { min: 0.9, max: 2.5 },
  axis: { min: 5, max: 200 },
  /** Blocks in one stand on one tier. */
  blocks: { min: 0, max: 99 },
  tierBlocks: { min: 1, max: 99 },
  totalBlocks: { min: 1, max: 240 },
  /** Seats of one block in one row. */
  rowSeats: { min: 4, max: 60 },
  seats: { min: 1, max: 80_000 },
  categories: { min: 1, max: 8 },
};

/** Which rule a design breaks: a key to look a text up by, never a text itself. */
export type DesignProblemKey =
  | 'gap'
  | 'opening'
  | 'tiers'
  | 'rows'
  | 'blocks'
  /** Measures that came with an existing stadium. */
  | 'measures'
  /** The stands would reach into the pitch. */
  | 'onPitch'
  | 'tooFar'
  | 'tooHigh'
  /** A tier without a single block. */
  | 'emptyTier'
  | 'tierBlocks'
  | 'totalBlocks'
  /** Too many blocks for the length of the stand, and too few. */
  | 'rowShort'
  | 'rowLong'
  | 'seats';

export interface DesignProblem {
  key: DesignProblemKey;
  /** 1 for the tier next to the pitch; missing when it is not about one tier. */
  tier?: number;
  group?: StandGroup;
  value: number;
  /** The limit that `value` is under or over. */
  limit: number;
}

export interface StadiumPlan {
  shape: StandsShape;
  /** In the order in which seats are numbered; their use is still to be decided. */
  blocks: Omit<DraftBlock, 'category' | 'away'>[];
  seatCount: number;
  /** Every block has category 0 here. */
  map: StadiumMap;
  /** Empty when the design can be built. Otherwise the rest shows the closest design that can be drawn. */
  problems: DesignProblem[];
}

const USUAL = {
  seatWidth: 0.52,
  aisle: 1.4,
  /** Height of the first row above the pitch (m). */
  baseY: 1.2,
  /** Rows get steeper from tier to tier, so that everybody sees the near touchline. */
  rows: [
    { rowDepth: 0.82, rowRise: 0.36 },
    { rowDepth: 0.82, rowRise: 0.5 },
    { rowDepth: 0.85, rowRise: 0.62 },
    { rowDepth: 0.85, rowRise: 0.66 },
  ],
  /** From the last row of a tier to the first row of the next one (m). */
  walkway: 2.5,
  step: 1.4,
};
/** Radius of a closed corner's inner edge, unless the gap is wider (m). */
const CORNER_RADIUS = 6;
const HALF = { x: PITCH.length / 2, z: PITCH.width / 2 };

const GROUP_OF: Record<StandId, StandGroup> = {
  ring: 'ring', e: 'end', w: 'end', s: 'side', n: 'side', se: 'corner', sw: 'corner', nw: 'corner', ne: 'corner',
};

/** Rounded, and never -0: the shape is compared and stored as text. */
const round = (value: number, digits: number) => Number(value.toFixed(digits)) + 0;
const metres = (value: number) => round(value, 3);
const radians = (value: number) => round(value, 6);

/** Half the size of the ring's inner edge. */
function axesOf({ template, gap, axes }: StadiumDesign): { a: number; b: number } {
  if (axes) return axes;
  const [x, z] = [HALF.x + gap, HALF.z + gap];
  if (template === 'round') return { a: Math.hypot(x, z), b: Math.hypot(x, z) };
  // The smallest ellipse around the pitch with its gap.
  return { a: Math.SQRT2 * x, b: Math.SQRT2 * z };
}

function edgesOf(design: StadiumDesign): [StandId, Stand['edge']][] {
  const { template, gap } = design;
  const line = (nx: number, nz: number): LineEdge => ({
    type: 'line',
    x: metres(nx * (HALF.x + gap)),
    z: metres(nz * (HALF.z + gap)),
    nx,
    nz,
    length: 0,
  });
  switch (template) {
    case 'oval':
    case 'round':
    case 'horseshoe': {
      const { a, b } = axesOf(design);
      const half = ((design.opening ?? 0) * Math.PI) / 360;
      const span: [number, number] | null = template === 'horseshoe' ? [radians(half), radians(Math.PI * 2 - half)] : null;
      return [['ring', { type: 'arc', cx: 0, cz: 0, a: metres(a), b: metres(b), span }]];
    }
    case 'single':
      return [['n', { ...line(0, -1), length: PITCH.length }]];
    case 'opposite':
      return [
        ['s', { ...line(0, 1), length: PITCH.length }],
        ['n', { ...line(0, -1), length: PITCH.length }],
      ];
    case 'rectangle': {
      // A corner is a quarter of a circle around the end of both lines, so that rows meet at any depth.
      const radius = Math.max(CORNER_RADIUS, gap);
      const [cx, cz] = [HALF.x + gap - radius, HALF.z + gap - radius];
      const end = metres(2 * cz);
      const side = metres(2 * cx);
      const corner = (sx: number, sz: number, quarter: number): Stand['edge'] => ({
        type: 'arc',
        cx: metres(sx * cx),
        cz: metres(sz * cz),
        a: metres(radius),
        b: metres(radius),
        span: [radians((quarter * Math.PI) / 2), radians(((quarter + 1) * Math.PI) / 2)],
      });
      const stands: [StandId, Stand['edge']][] = [
        ['e', { ...line(1, 0), length: end }],
        ['se', corner(1, 1, 0)],
        ['s', { ...line(0, 1), length: side }],
        ['sw', corner(-1, 1, 1)],
        ['w', { ...line(-1, 0), length: end }],
        ['nw', corner(-1, -1, 2)],
        ['n', { ...line(0, -1), length: side }],
        ['ne', corner(1, -1, 3)],
      ];
      return design.corners === 'closed' ? stands : stands.filter(([id]) => GROUP_OF[id] !== 'corner');
    }
  }
}

function tiersOf({ tiers }: StadiumDesign): StandTier[] {
  // Where the next tier can begin at the earliest.
  let [room, floor] = [0, 0];
  return tiers.map(({ rows, fixed }, k) => {
    const { rowDepth, rowRise } = fixed ?? USUAL.rows[Math.min(k, USUAL.rows.length - 1)];
    const innerOffset = Math.max(room, fixed?.innerOffset ?? 0);
    const baseY = Math.max(floor, fixed?.baseY ?? (k === 0 ? USUAL.baseY : 0));
    room = innerOffset + rows * rowDepth + USUAL.walkway;
    floor = baseY + rows * rowRise + USUAL.step;
    return { id: k + 1, rows, innerOffset: metres(innerOffset), baseY: metres(baseY), rowDepth, rowRise };
  });
}

/** The stands of a design. Check it with `planStadium` first: this one builds whatever it is told. */
export function shapeOf(design: StadiumDesign): StandsShape {
  const { seatWidth, aisle } = design.seating ?? USUAL;
  return {
    kind: 'stands',
    seatWidth,
    aisle,
    tiers: tiersOf(design),
    stands: edgesOf(design)
      .map(([id, edge]) => ({ id, edge, blocks: design.tiers.map(({ blocks }) => blocks[GROUP_OF[id]] ?? 0) }))
      .filter(({ blocks }) => blocks.some((n) => n > 0)),
  };
}

/** The groups of stands a design has blocks for. */
export function groupsOf({ template, corners }: Pick<StadiumDesign, 'template' | 'corners'>): StandGroup[] {
  if (template === 'rectangle') return corners === 'closed' ? ['side', 'end', 'corner'] : ['side', 'end'];
  return template === 'opposite' || template === 'single' ? ['side'] : ['ring'];
}

/** A design to start from. */
export function defaultDesign(template: Template): StadiumDesign {
  switch (template) {
    case 'rectangle':
      return {
        template,
        corners: 'closed',
        gap: 8,
        tiers: [
          { rows: 22, blocks: { side: 7, end: 5, corner: 2 } },
          { rows: 14, blocks: { side: 7, end: 5, corner: 3 } },
        ],
      };
    case 'oval':
      return { template, gap: 4, tiers: [{ rows: 22, blocks: { ring: 28 } }, { rows: 16, blocks: { ring: 32 } }] };
    case 'round':
      return { template, gap: 4, tiers: [{ rows: 20, blocks: { ring: 28 } }, { rows: 14, blocks: { ring: 32 } }] };
    case 'horseshoe':
      return { template, opening: 90, gap: 4, tiers: [{ rows: 24, blocks: { ring: 22 } }, { rows: 14, blocks: { ring: 24 } }] };
    case 'opposite':
      return { template, gap: 7, tiers: [{ rows: 18, blocks: { side: 7 } }, { rows: 10, blocks: { side: 7 } }] };
    case 'single':
      return { template, gap: 6, tiers: [{ rows: 16, blocks: { side: 7 } }] };
  }
}

const within = (value: number, { min, max }: { min: number; max: number }) => value >= min && value <= max;
const nearest = (value: number, { min, max }: { min: number; max: number }) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;

/** Reports what is outside its limits, and gives back a design that can at least be drawn. */
function settle(design: StadiumDesign, problems: DesignProblem[]): StadiumDesign {
  const keep = (
    value: number,
    limits: { min: number; max: number },
    where: Pick<DesignProblem, 'key' | 'tier' | 'group'>,
    whole = false,
  ): number => {
    if (within(value, limits) && (!whole || Number.isInteger(value))) return value;
    problems.push({ ...where, value, limit: value > limits.max ? limits.max : limits.min });
    return whole ? Math.round(nearest(value, limits)) : nearest(value, limits);
  };

  const settled: StadiumDesign = { ...design, gap: keep(design.gap, LIMITS.gap, { key: 'gap' }) };
  if (design.template === 'horseshoe') settled.opening = keep(design.opening ?? NaN, LIMITS.opening, { key: 'opening' });
  if (design.axes) {
    const { a, b } = design.axes;
    settled.axes = { a: keep(a, LIMITS.axis, { key: 'measures' }), b: keep(b, LIMITS.axis, { key: 'measures' }) };
    const reach = (HALF.x / settled.axes.a) ** 2 + (HALF.z / settled.axes.b) ** 2;
    if (reach >= 1) {
      problems.push({ key: 'onPitch', value: round(reach, 3), limit: 1 });
      delete settled.axes;
    }
  }
  if (design.seating) {
    settled.seating = {
      seatWidth: keep(design.seating.seatWidth, LIMITS.seatWidth, { key: 'measures' }),
      aisle: keep(design.seating.aisle, LIMITS.aisle, { key: 'measures' }),
    };
  }

  keep(design.tiers.length, LIMITS.tiers, { key: 'tiers' });
  const tiers = design.tiers.length > 0 ? design.tiers : defaultDesign(design.template).tiers;
  settled.tiers = tiers.slice(0, LIMITS.tiers.max).map(({ rows, blocks, fixed }, k) => {
    const tier = k + 1;
    const counted: TierDesign['blocks'] = {};
    for (const group of groupsOf(design)) {
      counted[group] = keep(blocks[group] ?? 0, LIMITS.blocks, { key: 'blocks', tier, group }, true);
    }
    return {
      rows: keep(rows, LIMITS.rows, { key: 'rows', tier }, true),
      blocks: counted,
      ...(fixed && {
        fixed: {
          innerOffset: keep(fixed.innerOffset, LIMITS.innerOffset, { key: 'measures', tier }),
          baseY: keep(fixed.baseY, LIMITS.baseY, { key: 'measures', tier }),
          rowDepth: keep(fixed.rowDepth, LIMITS.rowDepth, { key: 'measures', tier }),
          rowRise: keep(fixed.rowRise, LIMITS.rowRise, { key: 'measures', tier }),
        },
      }),
    };
  });
  return settled;
}

/** What a design comes to: blocks, seats and the stadium from above. Quick enough for every keystroke. */
export function planStadium(design: StadiumDesign): StadiumPlan {
  const problems: DesignProblem[] = [];
  const shape = shapeOf(settle(design, problems));
  const outlines = outlineStands(shape);
  const over = (key: DesignProblemKey, value: number, { min, max }: { min: number; max: number }, where: Partial<DesignProblem> = {}) => {
    if (value < min) problems.push({ key, ...where, value, limit: min });
    else if (value > max) problems.push({ key, ...where, value, limit: max });
  };

  for (const { id, innerOffset, baseY } of shape.tiers) {
    over('tooFar', innerOffset, LIMITS.innerOffset, { tier: id });
    over('tooHigh', baseY, LIMITS.baseY, { tier: id });
    const blocks = outlines.filter(({ place }) => place.tier === id);
    over(blocks.length === 0 ? 'emptyTier' : 'tierBlocks', blocks.length, LIMITS.tierBlocks, { tier: id });
    for (const group of groupsOf(design)) {
      const rows = blocks.filter(({ place }) => GROUP_OF[place.stand] === group).flatMap(({ fits }) => fits);
      if (rows.length === 0) continue;
      const [least, most] = [Math.min(...rows), Math.max(...rows)];
      if (least < LIMITS.rowSeats.min) problems.push({ key: 'rowShort', tier: id, group, value: least, limit: LIMITS.rowSeats.min });
      if (most > LIMITS.rowSeats.max) problems.push({ key: 'rowLong', tier: id, group, value: most, limit: LIMITS.rowSeats.max });
    }
  }
  over('totalBlocks', outlines.length, LIMITS.totalBlocks);
  const seatCount = outlines.reduce((sum, { fits }) => fits.reduce((n, fit) => n + Math.max(0, fit), sum), 0);
  over('seats', seatCount, LIMITS.seats);

  return {
    shape,
    blocks: outlines.map(({ place, fits }) => ({ stand: place.stand, tier: place.tier, label: place.label, rows: fits })),
    seatCount,
    map: mapOf(shape, outlines.map(({ place }) => ({ ...place, category: 0 }))),
    problems,
  };
}

/** Points a block loses for every tier below it: people pay for being close. */
const TIER_COST = 12;

/** Best seats first: category 1 gets the smallest share, and mirrored blocks always go together. */
function rank(places: BlockPlace[], categories: number): Map<string, number> {
  const scored = places.map(({ label, tier, center }) => ({ label, score: viewScore(...center) - TIER_COST * (tier - 1) }));
  scored.sort((p, q) => q.score - p.score);
  const levels = [...new Set(scored.map(({ score }) => score))];
  const chosen = new Map<string, number>();
  // With fewer different views than categories, mirrored blocks have to part.
  const parts = levels.length >= categories ? levels.map((level) => scored.filter(({ score }) => score === level)) : scored.map((s) => [s]);
  const total = (categories * (categories + 1)) / 2;
  let [category, done] = [1, 0];
  parts.forEach((part, i) => {
    const share = (category * (category + 1)) / 2 / total;
    const enough = done + part.length / 2 > share * scored.length;
    // Every category gets something while there is something left for it.
    const mustMove = parts.length - i <= categories - category;
    if (i > 0 && category < categories && (enough || mustMove)) category++;
    for (const { label } of part) chosen.set(label, category);
    done += part.length;
  });
  return chosen;
}

/** Behind a goal at the top, where visiting supporters usually sit. */
function awayEnd(places: BlockPlace[]): Set<string> {
  const top = Math.max(...places.map(({ tier }) => tier));
  const candidates = places.filter(({ tier }) => tier === top);
  for (const side of [1, -1]) {
    const end = candidates.filter(({ normal }) => normal[0] * side > 0.86);
    if (end.length > 0) return new Set(end.map(({ label }) => label));
  }
  // No stand behind a goal: the last block along the pitch.
  const farthest = Math.max(...candidates.map(({ center }) => center[0]));
  return new Set(candidates.filter(({ center }) => center[0] === farthest).slice(0, 1).map(({ label }) => label));
}

/** A first idea of what to sell each block as, by its label. */
export function suggestUse(shape: StandsShape, categories: number): Map<string, BlockUse> {
  const places = outlineStands(shape).map(({ place }) => place);
  if (places.length === 0) return new Map();
  const ranked = rank(places, Math.max(1, Math.min(categories, places.length)));
  const away = awayEnd(places);
  return new Map(
    places.map(({ label }): [string, BlockUse] => {
      const category = ranked.get(label) ?? 1;
      return [label, away.has(label) ? { category, away: true } : { category }];
    }),
  );
}

/** A stadium that came with the application, as a design that has the same blocks and the same seats. */
export function designOf({ bowl: { a, b, seatWidth, aisle }, tiers }: BowlShape): StadiumDesign {
  const usual = seatWidth === USUAL.seatWidth && aisle === USUAL.aisle;
  const gap = Math.min(a / Math.SQRT2 - HALF.x, b / Math.SQRT2 - HALF.z);
  return {
    template: a === b ? 'round' : 'oval',
    gap: metres(nearest(gap, LIMITS.gap)),
    axes: { a, b },
    ...(usual ? {} : { seating: { seatWidth, aisle } }),
    tiers: tiers.map(({ rows, blocks, innerOffset, baseY, rowDepth, rowRise }) => ({
      rows,
      blocks: { ring: blocks },
      fixed: { innerOffset, baseY, rowDepth, rowRise },
    })),
  };
}

/** A draft as the server would store it, to look at before it is saved. Only the server names versions. */
export function draftLayout(key: string, shape: StandsShape, blocks: DraftBlock[]): StadiumLayoutV2 {
  let seat = 0;
  const numbered = blocks.map(({ label, tier, stand, category, away, rows }, index) => {
    const seatStart = seat;
    const ranges = rows.map((count, r): [number, number, number] => {
      seat += count;
      return [r + 1, seat - count, count];
    });
    return { index, label, tier, stand, category, ...(away && { away }), seatStart, seatCount: seat - seatStart, rows: ranges };
  });
  const version = `draft-${hashString(JSON.stringify([shape, numbered])).toString(36)}`;
  return { format: 2, key, version, seatCount: seat, shape, blocks: numbered };
}
