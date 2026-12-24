import * as THREE from 'three';
import type { Block, Layout } from '../domain/layout';
import { isBowl, PITCH, type StadiumShape } from '../domain/shape';

export type ViewMode = 'stadium' | 'block' | 'seat';

/** Room the whole building takes, walls and roof included, measured from the centre spot (m). */
export interface Extent {
  /** Along the pitch. */
  halfWidth: number;
  /** Across the pitch. */
  halfDepth: number;
  top: number;
  /** Middle of the seats, seen from above: not the centre spot when a side has no stand. */
  middle: { x: number; z: number };
  /** Whether there are stands behind both goals and along both sides. */
  closed: boolean;
  /** Points around the building and the pitch, on the ground and on the roof: all that has to be on screen. */
  outline: [x: number, y: number, z: number][];
}

/** What stands around the last row and above it: a walkway, the walls and the roof (m). */
const SHELL = { side: 6.8, top: 10 };

/** Ground around the pitch that is seen where there is no stand (m). */
const GROUND = { x: PITCH.length / 2 + 9, z: PITCH.width / 2 + 7 };
/** Far edge and top of a scoreboard on posts behind a goal (m). */
const BOARD = { x: 67, y: 16 };

function outlineOf({ pos, blocks }: Layout): Extent['outline'] {
  const { x: gx, z: gz } = GROUND;
  const outline: Extent['outline'] = [
    [-gx, 0, -gz],
    [gx, 0, -gz],
    [-gx, 0, gz],
    [gx, 0, gz],
    [-BOARD.x, BOARD.y, 0],
    [BOARD.x, BOARD.y, 0],
  ];
  for (const { rows, normal } of blocks) {
    const { seatStart, count } = rows[rows.length - 1];
    for (const seat of [seatStart, seatStart + (count >> 1), seatStart + count - 1]) {
      const x = pos[seat * 3] + normal[0] * SHELL.side;
      const z = pos[seat * 3 + 2] + normal[1] * SHELL.side;
      outline.push([x, 0, z], [x, pos[seat * 3 + 1] + SHELL.top, z]);
    }
  }
  return outline;
}

export function extentOf(layout: Layout): Extent {
  const { pos } = layout;
  let [left, right, top, far, near] = [Infinity, -Infinity, 0, Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) {
    left = Math.min(left, pos[i]);
    right = Math.max(right, pos[i]);
    top = Math.max(top, pos[i + 1]);
    far = Math.min(far, pos[i + 2]);
    near = Math.max(near, pos[i + 2]);
  }
  // To the metre, so that a stadium that is alike on both sides has its middle at the centre spot.
  const middle = { x: Math.round((left + right) / 2) + 0, z: Math.round((far + near) / 2) + 0 };
  return {
    halfWidth: Math.max(-left, right) + SHELL.side,
    halfDepth: Math.max(-far, near) + SHELL.side,
    top: top + SHELL.top,
    middle,
    closed: [0, 1].every((axis) => [-1, 1].every((side) => layout.blocks.some(({ normal }) => normal[axis] * side > 0.7))),
    outline: outlineOf(layout),
  };
}

/** The stadium all distances below were chosen for. They grow and shrink with the size of others. */
const USUAL = { halfWidth: 133, halfDepth: 113, top: 42 };

/** Size of a stadium, 1 being the usual one, in steps of a hundredth. */
export const scaleOf = ({ halfWidth, halfDepth, top }: Extent): number =>
  Math.round(
    Math.max(halfWidth / USUAL.halfWidth, GROUND.x / USUAL.halfWidth, halfDepth / USUAL.halfDepth, top / USUAL.top) * 100,
  ) / 100;

export const EYE_HEIGHT = 1.25;
export const HOME_LOOK = new THREE.Vector3(0, 8, 0);
export const ORBIT_FOV = 50;
export const SEAT_FOV_MIN = 28;
export const SEAT_FOV_MAX = 80;
/** Half the width that has to fit on screen to see the whole stadium, and how far a view of it can be pushed (m). */
const HALF_WIDTH = 122;
export const stadiumReach = (scale: number) => HALF_WIDTH * scale;
/** Camera distance when a block opens, and the closest it can get (m). */
const BLOCK_DISTANCE = { min: 26, max: 43 };
export const BLOCK_NEAREST = 7;
/** Gap on screen between neighbouring seats that a finger can tell apart (px). */
const FINGER_SEAT = 36;
/** How steeply the camera looks down at a block, so that rows don't overlap. */
const BLOCK_ELEVATION = THREE.MathUtils.degToRad(38);
/** How much closer than the opening view one finger starts pushing, not turning. */
export const PUSH_ZOOM = 0.2;

const HALF_FOV = Math.tan(THREE.MathUtils.degToRad(ORBIT_FOV / 2));

/** 0 at the distance a view opens at, 1 as close as it goes. */
export const zoomBetween = (opening: number, nearest: number, distance: number) =>
  THREE.MathUtils.clamp((opening - distance) / (opening - nearest), 0, 1);

/** How much of its reach a view can be pushed by: little from afar, all of it from halfway in. */
export const pushShare = (zoom: number) => THREE.MathUtils.lerp(0.35, 1, Math.min(1, zoom * 2));

/** How far the visitor can zoom and tilt. */
export interface OrbitLimits {
  minDistance: number;
  maxDistance: number;
  minPolarAngle: number;
  maxPolarAngle: number;
}

export const stadiumLimits = (homeDistance: number, scale: number): OrbitLimits => ({
  // High enough above the roof at every angle, and always closer than the opening view.
  minDistance: Math.min(110 * scale, homeDistance * 0.7),
  // Far enough to look around, near enough to still see the blocks.
  maxDistance: Math.max(Math.min(470 * scale, homeDistance * 1.7), homeDistance * 1.15),
  minPolarAngle: 0.08,
  maxPolarAngle: 1.12,
});

export const BLOCK_LIMITS: OrbitLimits = {
  minDistance: BLOCK_NEAREST,
  maxDistance: 75,
  minPolarAngle: 0.2,
  maxPolarAngle: 1.5,
};

/** The opening view of a stadium. */
export interface HomeView {
  /** What it looks at, and turns around. */
  look: THREE.Vector3;
  /** From there to the camera (m). */
  distance: number;
  /** Where around the stadium the camera is: 0 at its side, a quarter turn behind a goal. */
  turn: number;
  /** How far the picture is moved up to have the stadium in the middle, as a share of the screen's height. */
  lift: number;
}

/** A screen held upright. */
const upright = (aspect: number) => aspect < 1;

/** Steeper on tall narrow screens. */
const homeElevation = (aspect: number) => THREE.MathUtils.degToRad(upright(aspect) ? 52 : 39.5);

/** Most of the screen that the stadium takes in the opening view, and more of a narrow one. */
const homeShare = (aspect: number) => ({ width: upright(aspect) ? 0.95 : 0.86, height: 0.94 });

/** From where the first stadium, a bowl, has always been shown on a screen with room for it. */
const bowlView = (aspect: number): HomeView => ({
  look: HOME_LOOK.clone(),
  distance: Math.max(278, HALF_WIDTH / (HALF_FOV * aspect)),
  turn: 0,
  lift: 0,
});

/** As close as the whole stadium stays on screen from one side of it. Looks at its middle, or where it is told to. */
function fitFrom({ outline }: Extent, aspect: number, turn: number, look?: THREE.Vector3): HomeView {
  const elevation = homeElevation(aspect);
  const [sin, cos] = [Math.sin(elevation), Math.cos(elevation)];
  const [ahead, side] = [Math.sin(turn), Math.cos(turn)];
  // Across the picture, up it and towards the camera, from the point it looks at.
  const points = outline.map(([x, y, z]) => {
    const up = y - HOME_LOOK.y;
    const across = x * side - z * ahead;
    const towards = x * ahead + z * side;
    return { x: across, y: up * cos - towards * sin, near: up * sin + towards * cos };
  });
  const spanAt = (distance: number, of: (point: (typeof points)[number]) => number, half: number) => {
    const at = points.map((point) => of(point) / ((distance - point.near) * half));
    return [Math.min(...at), Math.max(...at)];
  };
  // The look moves sideways until there is as much room on the left as on the right.
  const most = homeShare(aspect);
  const half = { x: HALF_FOV * aspect, y: HALF_FOV };
  const share = half.x * most.width;
  const [left, right] = [-1, 1].map((end) => Math.max(...points.map(({ x, near }) => near + (end * x) / share)));
  const middle = look ? look.x * side - look.z * ahead : Math.round(((right - left) * share) / 2) + 0;
  const fits = (distance: number) => {
    const [x0, x1] = spanAt(distance, ({ x }) => x - middle, half.x);
    const [y0, y1] = spanAt(distance, ({ y }) => y, half.y);
    return Math.max(-x0, x1) <= most.width && y1 - y0 <= 2 * most.height;
  };
  let [near, far] = [Math.max(...points.map((point) => point.near)) + 1, 4000];
  while (far - near > 0.1) {
    const between = (near + far) / 2;
    if (fits(between)) far = between;
    else near = between;
  }
  const [bottom, top] = spanAt(far, ({ y }) => y, half.y);
  return {
    look: look ?? new THREE.Vector3(middle * side + 0, HOME_LOOK.y, -middle * ahead + 0),
    distance: far,
    turn,
    lift: -(bottom + top) / 4,
  };
}

/**
 * Upright, a stadium with stands all around is shown lengthwise: it fills the height of a phone,
 * where from its side it would be a strip across the middle.
 */
export function homeView(shape: StadiumShape, extent: Extent, aspect: number): HomeView {
  if (upright(aspect)) return fitFrom(extent, aspect, extent.closed ? Math.PI / 2 : 0);
  return isBowl(shape) ? bowlView(aspect) : fitFrom(extent, aspect, 0);
}

const TURNS = 48;

/**
 * How far away the whole stadium fits an upright screen, by where around it the camera is, so that
 * it stays whole while it turns. Other screens have the room at any angle.
 */
export function distancesAround(extent: Extent, aspect: number, { look }: HomeView): ((turn: number) => number) | null {
  if (!upright(aspect)) return null;
  const all = Array.from({ length: TURNS }, (_, i) => fitFrom(extent, aspect, (i / TURNS) * Math.PI * 2, look).distance);
  return (turn) => {
    const at = THREE.MathUtils.euclideanModulo(turn / (Math.PI * 2), 1) * TURNS;
    const i = Math.floor(at) % TURNS;
    return THREE.MathUtils.lerp(all[i], all[(i + 1) % TURNS], at - Math.floor(at));
  };
}

export function homePosition(aspect: number, { look, distance, turn }: HomeView): THREE.Vector3 {
  const elevation = homeElevation(aspect);
  const flat = Math.cos(elevation);
  return new THREE.Vector3(Math.sin(turn) * flat, Math.sin(elevation), Math.cos(turn) * flat).multiplyScalar(distance).add(look);
}

/** Where the camera is in the lap around the stadium; `angle` runs from 0 to 2π. */
export function tourPosition(start: number, angle: number, scale: number): THREE.Vector3 {
  const f = angle / (Math.PI * 2);
  const radius = scale * (215 - 60 * Math.sin(Math.PI * f));
  const height = scale * (150 - 95 * Math.sin(Math.PI * f));
  return new THREE.Vector3(Math.cos(start + angle) * radius, height, Math.sin(start + angle) * radius);
}

/** What the lap looks at: the stands, wherever they are. */
export const tourLook = ({ middle }: Extent) => new THREE.Vector3(middle.x, HOME_LOOK.y, middle.z);

/**
 * From far away, a distant near plane keeps the pitch from flickering
 * through the ground underneath it.
 */
export const nearPlane = (fromCentre: number, scale: number) =>
  THREE.MathUtils.clamp((fromCentre - stadiumReach(scale) - 20) * 0.5, 0.3, 30);

/** Close enough to fill the screen's width with the block, within reason. */
export function blockDistance({ pos }: Layout, block: Block | undefined, aisle: number, aspect: number): number {
  if (!block) return BLOCK_DISTANCE.min;
  const { seatStart, count } = block.rows[block.rows.length >> 1];
  const last = seatStart + count - 1;
  const width = Math.hypot(pos[seatStart * 3] - pos[last * 3], pos[seatStart * 3 + 2] - pos[last * 3 + 2]) + 2 * aisle + 1.6;
  return THREE.MathUtils.clamp(width / (2 * HALF_FOV * aspect), BLOCK_DISTANCE.min, BLOCK_DISTANCE.max);
}

/** From this far, neighbouring seats are a finger apart on a screen of this height. */
export function fingerDistance(seatWidth: number, screenHeight: number, opening: number): number {
  const perMetre = FINGER_SEAT / seatWidth;
  return THREE.MathUtils.clamp(screenHeight / (2 * HALF_FOV * perMetre), BLOCK_NEAREST, opening);
}

/** Distance from the middle of a block to its farthest seat. */
export function blockRadius({ pos }: Layout, { center, seatStart, seatCount }: Block): number {
  let max = 0;
  for (let i = seatStart; i < seatStart + seatCount; i++) {
    max = Math.max(max, Math.hypot(pos[i * 3] - center[0], pos[i * 3 + 1] - center[1], pos[i * 3 + 2] - center[2]));
  }
  return max;
}

/** From the point a block is looked at to the camera, `distance` away in front of it. */
export function blockApproach({ normal }: Block, distance: number): THREE.Vector3 {
  const flat = Math.cos(BLOCK_ELEVATION);
  return new THREE.Vector3(-normal[0] * flat, Math.sin(BLOCK_ELEVATION), -normal[1] * flat).setLength(distance);
}

export const seatFov = (aspect: number) => (aspect < 1 ? 76 : 62);
