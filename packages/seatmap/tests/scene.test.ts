import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { venue } from '../src/config/venue';
import { defaultDesign, type StadiumDesign } from '../src/design';
import { buildLayout, type Layout } from '../src/domain/layout';
import { rebuildLayout } from '../src/domain/layoutExport';
import type { StadiumShape } from '../src/domain/shape';
import {
  distancesAround,
  extentOf,
  homePosition,
  homeView,
  ORBIT_FOV,
  scaleOf,
  stadiumLimits,
  stadiumReach,
  tourLook,
  tourPosition,
} from '../src/scene/framing';
import { buildPitch, buildScoreboards, buildStands } from '../src/scene/structure';
import { DESIGNS, draftOf, layoutOf } from './fixtures/build';

const built = (design: StadiumDesign): { layout: Layout; shape: StadiumShape } => {
  const document = layoutOf('test', draftOf(design));
  return { layout: rebuildLayout(document), shape: document.shape };
};
const LARGEST: StadiumDesign = {
  ...defaultDesign('oval'),
  tiers: [[28, 36], [20, 40], [24, 48]].map(([rows, ring]) => ({ rows, blocks: { ring } })),
};

const HIGH: StadiumDesign = {
  ...defaultDesign('opposite'),
  tiers: [20, 18, 16, 14].map((rows) => ({ rows, blocks: { side: 7 } })),
};

describe('framing', () => {
  it('keeps the distances of the first stadium', () => {
    const extent = extentOf(buildLayout(venue));
    const scale = scaleOf(extent);
    expect(scale).toBe(1);
    expect(tourLook(extent).toArray()).toEqual([0, 8, 0]);
    expect(homeView(venue, extent, 1.6)).toMatchObject({ distance: 278, turn: 0, lift: 0 });
    expect(homeView(venue, extent, 1.6).look.toArray()).toEqual([0, 8, 0]);
    expect(stadiumReach(scale)).toBe(122);
    expect(stadiumLimits(278, scale)).toMatchObject({ minDistance: 110, maxDistance: 470 });
    expect(tourPosition(0, 0, scale).toArray()).toEqual([215, 150, 0]);
  });

  const others = Object.entries({ ...DESIGNS, largest: LARGEST, high: HIGH });

  /** Where the seats and the corners of the pitch are in the opening view: -1 to 1 across the screen and up it. */
  const seenIn = ({ layout, shape }: ReturnType<typeof built>, aspect: number) => {
    const view = homeView(shape, extentOf(layout), aspect);
    const camera = new THREE.PerspectiveCamera(ORBIT_FOV, aspect, 0.3, 4000);
    camera.position.copy(homePosition(aspect, view));
    camera.lookAt(view.look);
    camera.updateMatrixWorld();
    const box = new THREE.Box2();
    const show = (x: number, y: number, z: number) => {
      const at = new THREE.Vector3(x, y, z).project(camera);
      box.expandByPoint(new THREE.Vector2(at.x, at.y + 2 * view.lift));
    };
    for (let i = 0; i < layout.pos.length; i += 3) show(layout.pos[i], layout.pos[i + 1], layout.pos[i + 2]);
    for (const x of [-52.5, 52.5]) for (const z of [-34, 34]) show(x, 0, z);
    return box;
  };

  it.each(others)('opens with all of a stadium on screen, and as large as it goes: %s', (name, design) => {
    for (const aspect of [320 / 568, 390 / 844, 820 / 1180, 1440 / 900, 844 / 390]) {
      const { min, max } = seenIn(built(design), aspect);
      expect(Math.max(-min.x, max.x, -min.y, max.y)).toBeLessThan(0.95);
      const [across, up] = [(max.x - min.x) / 2, (max.y - min.y) / 2];
      // Walls and roof come around the seats, and a wide screen can be too low for a deep stadium.
      expect(Math.max(across, up)).toBeGreaterThan(0.6);
      if (aspect < 1 || (aspect < 2 && name !== 'high')) expect(across).toBeGreaterThan(0.65);
    }
  });

  it.each(others)('keeps the visitor above the roof and near the stadium: %s', (_, design) => {
    const { layout, shape } = built(design);
    const extent = extentOf(layout);
    for (const aspect of [390 / 844, 1440 / 900]) {
      const { distance, look } = homeView(shape, extent, aspect);
      const limits = stadiumLimits(distance, scaleOf(extent));
      expect(look.y + limits.minDistance * Math.cos(limits.maxPolarAngle)).toBeGreaterThan(extent.top + 5);
      expect(limits.minDistance).toBeLessThan(distance);
      expect(limits.maxDistance / distance).toBeGreaterThan(1.1);
      expect(limits.maxDistance / distance).toBeLessThan(1.75);
    }
  });

  it('keeps all of every stadium on an upright screen from any side of it', () => {
    const aspect = 360 / 594;
    for (const [name, design] of others) {
      const { layout, shape } = built(design);
      const extent = extentOf(layout);
      const view = homeView(shape, extent, aspect);
      expect(view.turn, name).toBe(extent.closed ? Math.PI / 2 : 0);
      const distanceAt = distancesAround(extent, aspect, view)!;
      expect(distanceAt(view.turn), name).toBeCloseTo(view.distance, 0);
      const camera = new THREE.PerspectiveCamera(ORBIT_FOV, aspect, 0.3, 4000);
      for (let turn = -3; turn < 3; turn += 0.25) {
        camera.position.copy(homePosition(aspect, { ...view, turn, distance: distanceAt(turn) }));
        camera.lookAt(view.look);
        camera.updateMatrixWorld();
        for (let i = 0; i < layout.pos.length; i += 300) {
          const at = new THREE.Vector3(layout.pos[i], layout.pos[i + 1], layout.pos[i + 2]).project(camera);
          expect(Math.abs(at.x), name).toBeLessThan(1);
        }
      }
    }
    const usual = extentOf(buildLayout(venue));
    expect(distancesAround(usual, 1.6, homeView(venue, usual, 1.6))).toBeNull();
  });

  it('goes around the outside of every stadium', () => {
    for (const [, design] of others) {
      const extent = extentOf(built(design).layout);
      for (let angle = 0; angle < Math.PI * 2; angle += 0.2) {
        const { x, y, z } = tourPosition(Math.PI / 2, angle, scaleOf(extent));
        expect(Math.abs(x) > extent.halfWidth || Math.abs(z) > extent.halfDepth || y > extent.top + 5).toBe(true);
      }
    }
  });

  it('looks at the stands in a lap, not at an empty side', () => {
    const look = tourLook(extentOf(built(DESIGNS.single).layout));
    expect(look.z).toBeLessThan(-34);
    expect(look.x).toBe(0);
    expect(tourLook(extentOf(built(DESIGNS['rectangle-closed']).layout)).toArray()).toEqual([0, 8, 0]);
  });
});

describe('structure', () => {
  beforeAll(() => {
    // Textures are drawn on a canvas; here only the shapes matter.
    const context = new Proxy({}, { get: () => () => ({ addColorStop: () => undefined }), set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
  });
  afterAll(() => void vi.unstubAllGlobals());

  const cases: [string, () => { layout: Layout; shape: StadiumShape }][] = [
    ['grand-oasis', () => ({ layout: buildLayout(venue), shape: venue })],
    ...Object.entries(DESIGNS).map(([name, design]): [string, () => ReturnType<typeof built>] => [name, () => built(design)]),
    [
      'stands of different heights',
      () =>
        built({
          template: 'rectangle',
          corners: 'closed',
          gap: 8,
          tiers: [
            { rows: 20, blocks: { side: 7, end: 5, corner: 2 } },
            { rows: 14, blocks: { side: 7 } },
          ],
        }),
    ],
  ];

  it.each(cases)('puts a step under every seat: %s', (_, make) => {
    const { layout, shape } = make();
    const scene = new THREE.Scene();
    buildStands(scene, shape);
    scene.updateMatrixWorld();
    const ray = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    for (let seat = 0; seat < layout.seatCount; seat += 211) {
      const [x, y, z] = layout.pos.subarray(seat * 3, seat * 3 + 3);
      ray.set(new THREE.Vector3(x, y + 0.5, z), down);
      // Straight edges between the points of a curve cut it short by centimetres, never by a row.
      expect(ray.intersectObjects(scene.children)[0]?.distance).toBeCloseTo(0.5, 3);
    }
  });

  it.each(cases)('leaves the pitch free: %s', (_, make) => {
    const { shape } = make();
    const scene = new THREE.Scene();
    buildStands(scene, shape);
    buildScoreboards(scene, shape, new THREE.Texture());
    scene.updateMatrixWorld();
    const ray = new THREE.Raycaster();
    const up = new THREE.Vector3(0, 1, 0);
    for (let x = -54; x <= 54; x += 9) {
      for (let z = -34; z <= 34; z += 8.5) {
        ray.set(new THREE.Vector3(x, 0.1, z), up);
        expect(ray.intersectObjects(scene.children)).toEqual([]);
      }
    }
  });

  it('puts the scoreboards over the stands behind the goals, or on posts', () => {
    const boardsOf = (shape: StadiumShape) => {
      const scene = new THREE.Scene();
      buildScoreboards(scene, shape, new THREE.Texture());
      return scene.children.filter((child) => (child as THREE.Mesh).geometry instanceof THREE.PlaneGeometry).map(({ position }) => position);
    };
    const heights = (name: string) => boardsOf(built(DESIGNS[name]).shape).map(({ y }) => y > 20);
    expect(heights('rectangle-open')).toEqual([true, true]);
    expect(heights('horseshoe')).toEqual([false, true]);
    expect(heights('opposite')).toEqual([false, false]);
    expect(boardsOf(venue).map(({ y }) => y)).toEqual([35.5, 35.5]);
  });

  it('lays grass from the pitch to the stands', () => {
    const scene = new THREE.Scene();
    buildPitch(scene, built(DESIGNS.single).shape);
    scene.updateMatrixWorld();
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 1, -39.5), new THREE.Vector3(0, -1, 0));
    expect(ray.intersectObjects(scene.children)[0].point.y).toBeGreaterThanOrEqual(0);
  });
});
