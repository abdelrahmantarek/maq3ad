import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { isBowl, PITCH, type StadiumShape, type Stand, type StandId, type StandTier } from '../domain/shape';
import { facadeTexture, goal, pitchPlaneSize, pitchTexture } from './builders';
import { edgeBand, edgeLength, edgePoint, ellipseDisc, endWall, ribbon, stretched, turnOf, type Rail } from './curveBand';
import { palette } from './palette';

const HALF = { x: PITCH.length / 2, z: PITCH.width / 2 };
/** Height of the wall beside and behind the seats (m). */
const PARAPET = 1.1;
/** From the last aisle of a stand to the wall that closes it, so that the names of the rows fit (m). */
const END_AISLE = 0.8;
/** The level behind the top row, from its back wall to the outside (m). */
const WALKWAY = 5;
/** How far a roof reaches over the seats, from the back wall (m). */
const ROOF_REACH = 15;
/** How steeply it rises towards the pitch: 4 m over its full depth. */
const ROOF_RISE = 4 / (ROOF_REACH + WALKWAY + 1);
/** Of the roof's outer edge above the top step (m). */
const ROOF_BASE = 5.5;
/** Length of the pictures of the fins outside and of the screens (m), and in how many equal parts each can be cut. */
const FACADE_PICTURE = { length: 19.1, parts: 8 };
const LED_PICTURE = { length: 88.6, parts: 4 };
/** Only spreads the numbers: how many LED pictures one unit of u stands for. */
const LED_REPEAT = 6;
/** In how many steps a shadow fades, and turns a corner. */
const SHADOW_STEPS = 6;
const BOARD = { width: 30, height: 11.25 };
/** Room under a scoreboard that stands on posts (m). */
const POST_HEIGHT = 4;

/** One tier of one stand, and the walls in front of it and behind it. */
interface Deck {
  tier: StandTier;
  /** Where its steps begin and end, behind the stand's inner edge (m). */
  inner: number;
  outer: number;
  /** Foot of the front wall, and height of the first and the last step (m). */
  floor: number;
  y0: number;
  y1: number;
}

interface Spot {
  x: number;
  z: number;
}

interface Building {
  stand: Stand;
  decks: Deck[];
  /** The back of the top row, from where the walkway, the outside and the roof are measured. */
  rim: Rail;
}

const topOf = (tier: StandTier) => tier.baseY + tier.rows * tier.rowRise;

function decksOf(stand: Stand, tiers: readonly StandTier[]): Deck[] {
  const decks: Deck[] = [];
  tiers.forEach((tier, k) => {
    if (!(stand.blocks[k] > 0)) return;
    const below = decks.at(-1);
    decks.push({
      tier,
      inner: tier.innerOffset - 0.6,
      outer: tier.innerOffset + tier.rows * tier.rowDepth + 0.4,
      // A tier hangs over the one below; with nothing below, its front goes down to the ground.
      floor: below ? Math.min(tier.baseY - 2.4, below.y1) : 0,
      y0: tier.baseY,
      y1: topOf(tier),
    });
  });
  return decks;
}

/** The stand that continues where this one ends, on the same rows. */
function neighbourOf(stands: readonly Stand[], stand: Stand, f: 0 | 1): Stand | undefined {
  return stands.find(
    (other) =>
      other !== stand &&
      [0, 20].every((offset) => {
        const [p, q] = [edgePoint(stand.edge, offset, f), edgePoint(other.edge, offset, f === 0 ? 1 : 0)];
        return Math.hypot(p.x - q.x, p.z - q.z) < 0.05;
      }),
  );
}

/** Every stand with its own steps, walls and roof. A bowl is a single stand that goes all the way round. */
function buildingsOf(shape: StadiumShape): Building[] {
  const stands: Stand[] = isBowl(shape)
    ? [
        {
          id: 'ring',
          edge: { type: 'arc', cx: 0, cz: 0, a: shape.bowl.a, b: shape.bowl.b, span: null },
          blocks: shape.tiers.map(({ blocks }) => blocks),
        },
      ]
    : shape.stands.map((stand) => {
        const open = ([0, 1] as const).map((f) => (neighbourOf(shape.stands, stand, f) ? 0 : END_AISLE));
        return { ...stand, edge: stretched(stand.edge, open[0], open[1]) };
      });
  return stands.flatMap((stand) => {
    const decks = decksOf(stand, shape.tiers);
    const top = decks.at(-1);
    return top ? [{ stand, decks, rim: { offset: top.outer, y: top.y1 } }] : [];
  });
}

/** Height of a roof at an offset from the stand's inner edge. */
const roofAt = (rim: Rail, offset: number) => rim.y + ROOF_BASE + (rim.offset + WALKWAY + 1 - offset) * ROOF_RISE;

/** The roof's edge on the pitch's side: over the seats, never over the pitch. */
const lipOf = ({ rim }: Building): Rail => {
  const offset = Math.max(rim.offset - ROOF_REACH, 0);
  return { offset, y: roofAt(rim, offset) };
};

/** What an end of a stand shows of these tiers, and of the building behind them when the last one is among them. */
function profileOf({ decks, rim }: Building, open: readonly Deck[]): Rail[] {
  const outline: Rail[] = [{ offset: open[0].inner, y: 0 }];
  let reached = -Infinity;
  for (const { inner, outer, y0, y1 } of open) {
    outline.push({ offset: Math.max(inner, reached + 0.01), y: y0 + PARAPET }, { offset: outer, y: y1 + PARAPET });
    reached = outer;
  }
  if (open[open.length - 1] !== decks[decks.length - 1]) return [...outline, { offset: reached, y: 0 }];
  const outside = rim.offset + WALKWAY;
  return [
    ...outline,
    { offset: rim.offset, y: roofAt(rim, rim.offset) },
    { offset: outside, y: roofAt(rim, outside) },
    { offset: outside, y: 0 },
  ];
}

/**
 * Lays one long picture along stands of these lengths, one after the other, so that it runs on
 * around a corner. It is stretched a little to end on a whole part: a ring then meets itself.
 */
function layPicture(lengths: number[], picture: { length: number; parts: number }, repeat: number): [number, number][] {
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const pictures = Math.max(1, Math.round((total / picture.length) * picture.parts)) / picture.parts;
  let done = 0;
  return lengths.map((length) => {
    const from = done / total;
    done += length;
    return [(from * pictures) / repeat, ((done / total) * pictures) / repeat];
  });
}

/** The ground between the pitch and the stands. */
function apronOf(stands: readonly Stand[]): THREE.BufferGeometry {
  const ring = stands.find(({ id }) => id === 'ring')?.edge;
  if (ring?.type === 'arc') return ellipseDisc(ring, 0.4);
  const room = new Map<StandId, number>();
  for (const { id, edge } of stands) {
    if (edge.type === 'line') room.set(id, edge.nx !== 0 ? Math.abs(edge.x) - HALF.x : Math.abs(edge.z) - HALF.z);
  }
  // Sides without a stand get as much ground as the others.
  const least = Math.min(...room.values());
  const reach = (id: StandId) => (room.get(id) ?? least) + 0.4;
  const [left, right] = [-HALF.x - reach('w'), HALF.x + reach('e')];
  const [far, near] = [-HALF.z - reach('n'), HALF.z + reach('s')];
  const geometry = new THREE.PlaneGeometry(right - left, near - far);
  return geometry.rotateX(-Math.PI / 2).translate((left + right) / 2, 0, (far + near) / 2);
}

/** The pitch, the ground around it and what stands on it. */
export function buildPitch(scene: THREE.Scene, shape: StadiumShape): void {
  const apron = new THREE.Mesh(
    apronOf(buildingsOf(shape).map(({ stand }) => stand)),
    new THREE.MeshBasicMaterial({ color: palette.apron, side: THREE.DoubleSide }),
  );
  scene.add(apron);

  const [pw, ph] = pitchPlaneSize();
  const pitchGeo = new THREE.PlaneGeometry(pw, ph);
  pitchGeo.rotateX(-Math.PI / 2);
  const pitch = new THREE.Mesh(pitchGeo, new THREE.MeshBasicMaterial({ map: pitchTexture() }));
  pitch.position.y = 0.03;
  scene.add(pitch);

  scene.add(goal(PITCH.length / 2, -1), goal(-PITCH.length / 2, 1));
}

/** The steps of a tier: for each row the tread the seats stand on, and the riser behind it. */
function stepsOf(edge: Stand['edge'], { tier, inner, outer }: Deck): THREE.BufferGeometry[] {
  return Array.from({ length: tier.rows }, (_, r) => {
    const y = tier.baseY + r * tier.rowRise;
    const near = r === 0 ? inner : tier.innerOffset + r * tier.rowDepth;
    const far = r === tier.rows - 1 ? outer : tier.innerOffset + (r + 1) * tier.rowDepth;
    return [
      edgeBand(edge, { offset: near, y }, { offset: far, y }),
      edgeBand(edge, { offset: far, y }, { offset: far, y: y + tier.rowRise }),
    ];
  }).flat();
}

/** Closes a stand that ends in the open, down to where a lower neighbour covers it. */
function endWallsOf(buildings: readonly Building[], building: Building): THREE.BufferGeometry[] {
  const { stand, decks } = building;
  if (turnOf(stand.edge) === 1) return [];
  return ([0, 1] as const).flatMap((f) => {
    const neighbour = neighbourOf(buildings.map((b) => b.stand), stand, f);
    const covered = buildings.find((b) => b.stand === neighbour)?.decks.map(({ tier }) => tier.id) ?? [];
    const open = decks.filter(({ tier }) => !covered.includes(tier.id));
    return open.length > 0 ? [endWall(stand.edge, f, profileOf(building, open))] : [];
  });
}

/** Its shadow on the ground: along the outside, and round the ends that stand in the open. */
function shadowOf(buildings: readonly Building[], { stand }: Building, outside: number): THREE.BufferGeometry[] {
  const { reach } = palette.shadow;
  const strips = Array.from({ length: SHADOW_STEPS }, (_, i) => (i * reach) / SHADOW_STEPS);
  const width = reach / SHADOW_STEPS;
  /** A strip that is dark on the side of the building and lighter away from it. */
  const shaded = (band: THREE.BufferGeometry, light: (corner: number) => number) => {
    const shade = Array.from({ length: band.getAttribute('position').count }, (_, i) => [1, 1, 1, Math.max(0, light(i))]);
    return band.setAttribute('color', new THREE.Float32BufferAttribute(shade.flat(), 4));
  };
  const y = -0.1;
  // The corners of a band take turns: one on its near rail, one on its far rail.
  const along = strips.map((from) =>
    shaded(
      edgeBand(stand.edge, { offset: outside + from, y }, { offset: outside + from + width, y }),
      (i) => 1 - (from + (i % 2) * width) / reach,
    ),
  );
  if (turnOf(stand.edge) === 1) return along;
  const ends = ([0, 1] as const).flatMap((f) => {
    if (neighbourOf(buildings.map((b) => b.stand), stand, f)) return [];
    const a = edgePoint(stand.edge, 0, f);
    const b = edgePoint(stand.edge, outside, f);
    const out = { x: (b.x - a.x) / outside, z: (b.z - a.z) / outside };
    // Away from the stand, along its edge.
    const inside: Spot = edgePoint(stand.edge, 0, f === 0 ? 0.01 : 0.99);
    const side = Math.sign((a.x - inside.x) * -out.z + (a.z - inside.z) * out.x);
    const beyond = { x: -out.z * side, z: out.x * side };
    return strips.map((from) => {
      /** Round a corner, from facing one way to facing the other. */
      const corner = (at: Spot, first: Spot, then: Spot, away: number) =>
        Array.from({ length: SHADOW_STEPS + 1 }, (_, k) => {
          const t = (k / SHADOW_STEPS) * (Math.PI / 2);
          return {
            x: at.x + (first.x * Math.cos(t) + then.x * Math.sin(t)) * away,
            z: at.z + (first.z * Math.cos(t) + then.z * Math.sin(t)) * away,
          };
        });
      const rails = [from, from + width].map((away) => [
        ...corner(a, { x: -out.x, z: -out.z }, beyond, away),
        ...corner(b, beyond, out, away),
      ]);
      return shaded(ribbon(rails[0], rails[1], y), (i) => 1 - (from + (i % 2) * width) / reach);
    });
  });
  return [...along, ...ends];
}

/** Everything the seats stand on and under: steps, walls, the outside and the roof. */
export function buildStands(scene: THREE.Scene, shape: StadiumShape): void {
  const buildings = buildingsOf(shape);
  /** One mesh for the same part of every stand, so that more stands are not more work to draw. */
  const add = (material: THREE.Material, partsOf: (building: Building, i: number) => THREE.BufferGeometry[]) => {
    const parts = buildings.flatMap(partsOf);
    if (parts.length > 0) scene.add(new THREE.Mesh(mergeGeometries(parts), material));
  };
  const concrete = new THREE.MeshLambertMaterial({ color: palette.concrete, side: THREE.DoubleSide });
  const wall = new THREE.MeshLambertMaterial({ color: palette.wall, side: THREE.DoubleSide });

  for (const { id } of shape.tiers) {
    const onTier = (partsOf: (edge: Stand['edge'], deck: Deck) => THREE.BufferGeometry[]) => ({ stand, decks }: Building) =>
      decks.filter(({ tier }) => tier.id === id).flatMap((deck) => partsOf(stand.edge, deck));
    add(concrete, onTier(stepsOf));
    add(wall, onTier((edge, { inner, floor, y0 }) => [edgeBand(edge, { offset: inner, y: floor }, { offset: inner, y: y0 })]));
    add(
      wall,
      onTier((edge, { outer, y1 }) => [
        edgeBand(edge, { offset: outer, y: Math.max(0, y1 - 3) }, { offset: outer, y: y1 + PARAPET }),
      ]),
    );
  }
  add(wall, (building) => endWallsOf(buildings, building));

  const outsideOf = ({ rim }: Building) => rim.offset + WALKWAY;
  add(concrete, (building) => {
    const y = building.rim.y - 0.2;
    return [edgeBand(building.stand.edge, { offset: building.rim.offset, y }, { offset: outsideOf(building), y })];
  });
  const map = facadeTexture();
  const pictures = layPicture(buildings.map((b) => edgeLength(b.stand.edge, outsideOf(b))), FACADE_PICTURE, map.repeat.x);
  add(new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }), (building, i) => {
    const offset = outsideOf(building);
    return [edgeBand(building.stand.edge, { offset, y: 0 }, { offset, y: building.rim.y + 5 }, pictures[i])];
  });

  // The building keeps some light from the ground around it, less and less further out.
  const { color, opacity } = palette.shadow;
  add(
    new THREE.MeshBasicMaterial({ color, opacity, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    (building) => shadowOf(buildings, building, outsideOf(building)),
  );

  const glass = { transparent: true, side: THREE.DoubleSide, depthWrite: false } as const;
  add(new THREE.MeshBasicMaterial({ ...palette.roof, ...glass }), (building) => {
    const offset = outsideOf(building) + 1;
    return [edgeBand(building.stand.edge, { offset, y: roofAt(building.rim, offset) }, lipOf(building))];
  });
  add(new THREE.MeshBasicMaterial({ ...palette.roofLight, ...glass, fog: false }), (building) => {
    const lip = lipOf(building);
    return [edgeBand(building.stand.edge, lip, { offset: lip.offset - 0.45, y: lip.y - 0.15 })];
  });
}

/** The band of screens along the front of the second tier, or of the only one. */
export function buildLedRibbon(scene: THREE.Scene, shape: StadiumShape, texture: THREE.Texture): void {
  texture.repeat.set(LED_REPEAT, 1);
  const bands = buildingsOf(shape).map(({ stand: { edge }, decks }) => {
    const { inner, y0 } = decks[1] ?? decks[0];
    return { edge, offset: inner - 0.08, y: y0 - 0.3 };
  });
  const lengths = bands.map(({ edge, offset }) => edgeLength(edge, offset));
  const pictures = layPicture(lengths, LED_PICTURE, LED_REPEAT);
  const parts = bands.map(({ edge, offset, y }, i) =>
    // In front of the first row there is less room above the ground.
    edgeBand(edge, { offset, y: Math.max(y - 1.5, 0.05) }, { offset, y }, pictures[i], 200),
  );
  scene.add(
    new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, fog: false })),
  );
}

/** Whether a stand is behind the goal at that end of the pitch. */
function coversEnd({ stand: { id, edge } }: Building, side: 1 | -1): boolean {
  if (id !== 'ring' || edge.type === 'line') return id === (side === 1 ? 'e' : 'w');
  if (!edge.span) return true;
  const [t0, t1] = edge.span;
  // The parameter of the goal, on any turn: 0 at +x and half a turn at -x.
  const goalAt = side === 1 ? 0 : Math.PI;
  return Math.ceil((t0 - goalAt) / (Math.PI * 2)) * Math.PI * 2 + goalAt <= t1;
}

/** Where a board goes over a stand. */
function boardOver(building: Building, shape: StadiumShape): Rail {
  const { rim } = building;
  if (isBowl(shape)) {
    // Under the roof, where the first stadium has always had them.
    return { offset: rim.offset - 6.4, y: rim.y + 3.5 };
  }
  // On the edge of the roof, out of the way of whoever looks at the seats below.
  const lip = lipOf(building);
  return { offset: lip.offset, y: lip.y + BOARD.height / 2 };
}

/** One board at each end of the pitch: over the stand there, or on posts behind the goal. */
export function buildScoreboards(scene: THREE.Scene, shape: StadiumShape, texture: THREE.Texture): void {
  const material = new THREE.MeshBasicMaterial({ map: texture, fog: false });
  const buildings = buildingsOf(shape);
  for (const side of [1, -1] as const) {
    const building = buildings.find((b) => coversEnd(b, side));
    const board = new THREE.Mesh(new THREE.PlaneGeometry(BOARD.width, BOARD.height), material);
    board.rotation.y = (-Math.PI / 2) * side;
    if (building) {
      const { edge } = building.stand;
      const { offset, y } = boardOver(building, shape);
      if (edge.type === 'line') board.position.set(edge.x + offset * side, y, edge.z);
      else board.position.set(edge.cx + (edge.a + offset) * side, y, edge.cz);
    } else {
      const [x, y] = [HALF.x + 14, POST_HEIGHT + BOARD.height / 2];
      board.position.set(x * side, y, 0);
      const top = POST_HEIGHT + BOARD.height;
      const frame: THREE.BufferGeometry[] = [-1, 1].map((k) =>
        new THREE.CylinderGeometry(0.35, 0.35, top, 10).translate((x + 0.5) * side, top / 2, (k * BOARD.width) / 3),
      );
      frame.push(new THREE.BoxGeometry(0.3, BOARD.height + 0.6, BOARD.width + 0.6).translate((x + 0.2) * side, y, 0));
      scene.add(new THREE.Mesh(mergeGeometries(frame), new THREE.MeshLambertMaterial({ color: palette.wall })));
    }
    scene.add(board);
  }
}
