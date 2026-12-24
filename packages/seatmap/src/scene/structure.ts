import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BowlShape } from '../domain/shape';
import { facadeTexture, goal, PITCH, pitchPlaneSize, pitchTexture } from './builders';
import { ellipseBand } from './curveBand';
import { palette } from './palette';

/** The land, the pitch and what stands on it. */
export function buildPitch(scene: THREE.Scene, { bowl: { a, b } }: BowlShape): void {
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(1500, 64),
    new THREE.MeshBasicMaterial({ color: palette.ground }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.2;
  scene.add(ground);

  const apron = new THREE.Mesh(
    ellipseBand(0.01, 0.01, 0, a + 0.4, b + 0.4, 0),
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

/** Everything the seats stand on and under: steps, walls, the outside and the roof. */
export function buildStands(scene: THREE.Scene, { bowl: { a, b }, tiers }: BowlShape): void {
  const concrete = new THREE.MeshLambertMaterial({ color: palette.concrete, side: THREE.DoubleSide });
  const wall = new THREE.MeshLambertMaterial({ color: palette.wall, side: THREE.DoubleSide });

  for (const tier of tiers) {
    const inner = tier.innerOffset - 0.6;
    const outer = tier.innerOffset + tier.rows * tier.rowDepth + 0.4;
    const y0 = tier.baseY;
    const y1 = tier.baseY + tier.rows * tier.rowRise;
    // One step per row: the tread the seats stand on, and the riser behind it.
    const steps: THREE.BufferGeometry[] = [];
    for (let r = 0; r < tier.rows; r++) {
      const y = tier.baseY + r * tier.rowRise;
      const near = r === 0 ? inner : tier.innerOffset + r * tier.rowDepth;
      const far = r === tier.rows - 1 ? outer : tier.innerOffset + (r + 1) * tier.rowDepth;
      steps.push(ellipseBand(a + near, b + near, y, a + far, b + far, y));
      steps.push(ellipseBand(a + far, b + far, y, a + far, b + far, y + tier.rowRise));
    }
    scene.add(new THREE.Mesh(mergeGeometries(steps), concrete));
    const floor = tier.id === 1 ? 0 : y0 - 2.4;
    scene.add(new THREE.Mesh(ellipseBand(a + inner, b + inner, floor, a + inner, b + inner, y0), wall));
    scene.add(new THREE.Mesh(ellipseBand(a + outer, b + outer, y1 - 3, a + outer, b + outer, y1 + 1.1), wall));
  }

  const top = tiers[tiers.length - 1];
  const rim = top.innerOffset + top.rows * top.rowDepth + 0.4;
  const rimY = top.baseY + top.rows * top.rowRise;
  const facadeOff = rim + 5;
  scene.add(new THREE.Mesh(ellipseBand(a + rim, b + rim, rimY - 0.2, a + facadeOff, b + facadeOff, rimY - 0.2), concrete));
  scene.add(
    new THREE.Mesh(
      ellipseBand(a + facadeOff, b + facadeOff, 0, a + facadeOff, b + facadeOff, rimY + 5),
      new THREE.MeshBasicMaterial({ map: facadeTexture(), side: THREE.DoubleSide }),
    ),
  );

  const roofOuter = facadeOff + 1;
  const roofInner = rim - 15;
  const glass = { transparent: true, side: THREE.DoubleSide, depthWrite: false } as const;
  scene.add(
    new THREE.Mesh(
      ellipseBand(a + roofOuter, b + roofOuter, rimY + 5.5, a + roofInner, b + roofInner, rimY + 9.5),
      new THREE.MeshBasicMaterial({ ...palette.roof, ...glass }),
    ),
  );
  scene.add(
    new THREE.Mesh(
      ellipseBand(a + roofInner, b + roofInner, rimY + 9.5, a + roofInner - 0.45, b + roofInner - 0.45, rimY + 9.35),
      new THREE.MeshBasicMaterial({ ...palette.roofLight, ...glass, fog: false }),
    ),
  );
}

/** The band of screens along the front of the second tier. */
export function buildLedRibbon(scene: THREE.Scene, { bowl: { a, b }, tiers }: BowlShape, texture: THREE.Texture): void {
  const tier = tiers[1];
  const off = tier.innerOffset - 0.68;
  const y = tier.baseY - 0.3;
  texture.repeat.set(6, 1);
  scene.add(
    new THREE.Mesh(
      ellipseBand(a + off, b + off, y - 1.5, a + off, b + off, y, 0, Math.PI * 2, 200, 1),
      new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, fog: false }),
    ),
  );
}

/** One board above each end of the pitch. */
export function buildScoreboards(scene: THREE.Scene, { bowl: { a }, tiers }: BowlShape, texture: THREE.Texture): void {
  const top = tiers[tiers.length - 1];
  const x = a + top.innerOffset + top.rows * top.rowDepth - 6;
  const y = top.baseY + top.rows * top.rowRise + 3.5;
  const mat = new THREE.MeshBasicMaterial({ map: texture, fog: false });
  for (const side of [1, -1]) {
    const board = new THREE.Mesh(new THREE.PlaneGeometry(30, 11.25), mat);
    board.position.set(x * side, y, 0);
    board.rotation.y = (-Math.PI / 2) * side;
    scene.add(board);
  }
}
