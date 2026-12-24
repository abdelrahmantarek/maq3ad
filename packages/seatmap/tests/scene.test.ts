import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { venue } from '../src/config/venue';
import { defaultDesign, type StadiumDesign } from '../src/design';
import { buildLayout, type Layout } from '../src/domain/layout';
import { rebuildLayout } from '../src/domain/layoutExport';
import type { StadiumShape } from '../src/domain/shape';
import { extentOf, homeDistanceFor, scaleOf, stadiumLimits, stadiumReach, tourLook, tourPosition } from '../src/scene/framing';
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

describe('framing', () => {
  it('keeps the distances of the first stadium', () => {
    const extent = extentOf(buildLayout(venue));
    const scale = scaleOf(extent);
    expect(scale).toBe(1);
    expect(tourLook(extent).toArray()).toEqual([0, 8, 0]);
    expect(homeDistanceFor(1.6, scale)).toBe(278);
    expect(stadiumReach(scale)).toBe(122);
    expect(stadiumLimits(278, scale)).toMatchObject({ minDistance: 110, maxDistance: 470 });
    expect(tourPosition(0, 0, scale).toArray()).toEqual([215, 150, 0]);
  });

  it('steps back for a larger one, and no closer for a smaller one', () => {
    const large = extentOf(built(LARGEST).layout);
    expect(scaleOf(large)).toBeGreaterThan(1);
    expect(155 * scaleOf(large)).toBeGreaterThan(large.halfWidth);
    expect(scaleOf(extentOf(built(DESIGNS.single).layout))).toBe(1);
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
