import * as THREE from 'three';
import type { Block, Layout } from '../domain/layout';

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
}

/** What stands around the last row and above it: a walkway, the walls and the roof (m). */
const SHELL = { side: 6.8, top: 10 };

export function extentOf({ pos }: Layout): Extent {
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
  };
}

/**
 * The stadium all distances below were chosen for. They grow with a larger one, and stay as they
 * are for a smaller one.
 */
const USUAL: Omit<Extent, 'middle'> = { halfWidth: 133, halfDepth: 113, top: 42 };

export const scaleOf = ({ halfWidth, halfDepth, top }: Extent): number =>
  Math.max(1, halfWidth / USUAL.halfWidth, halfDepth / USUAL.halfDepth, top / USUAL.top);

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
  minDistance: 110 * scale,
  maxDistance: Math.max(470 * scale, homeDistance * 1.15),
  minPolarAngle: 0.08,
  maxPolarAngle: 1.12,
});

export const BLOCK_LIMITS: OrbitLimits = {
  minDistance: BLOCK_NEAREST,
  maxDistance: 75,
  minPolarAngle: 0.2,
  maxPolarAngle: 1.5,
};

/** Distance from which the whole stadium fits on a screen of this shape (m). */
export const homeDistanceFor = (aspect: number, scale: number) =>
  Math.max(278 * scale, stadiumReach(scale) / (HALF_FOV * aspect));

/** Far enough to see the whole stadium, and steeper on tall narrow screens. */
export function homePosition(aspect: number, distance: number): THREE.Vector3 {
  const elevation = THREE.MathUtils.degToRad(aspect < 1 ? 52 : 39.5);
  return new THREE.Vector3(0, Math.sin(elevation), Math.cos(elevation)).multiplyScalar(distance).add(HOME_LOOK);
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
