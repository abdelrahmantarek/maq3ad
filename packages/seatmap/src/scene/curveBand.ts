import * as THREE from 'three';
import type { Block } from '../domain/layout';

/** Band between two concentric ellipses at (possibly) different heights. */
export function ellipseBand(
  a1: number, b1: number, y1: number,
  a2: number, b2: number, y2: number,
  t0 = 0, t1 = Math.PI * 2, segments = 160, uRepeat = 1,
): THREE.BufferGeometry {
  return strip(segments, uRepeat, (f) => {
    const t = t0 + (t1 - t0) * f;
    const c = Math.cos(t);
    const s = Math.sin(t);
    return [a1 * c, y1, b1 * s, a2 * c, y2, b2 * s];
  });
}

/** The part of a block between two offsets from its inner edge, at (possibly) different heights. */
export function blockBand(
  at: Block['at'],
  near: { offset: number; y: number },
  far: { offset: number; y: number },
  margin: Block['margin'],
  segments = 6,
): THREE.BufferGeometry {
  const [m, n] = [margin(near.offset), margin(far.offset)];
  return strip(segments, 1, (f) => {
    const [p, q] = [at(near.offset, m + (1 - 2 * m) * f), at(far.offset, n + (1 - 2 * n) * f)];
    return [p.x, near.y, p.z, q.x, far.y, q.z];
  });
}

/** A strip of quads; `edgesAt` gives a point of its first edge and one of its second, `f` along the strip. */
function strip(segments: number, uRepeat: number, edgesAt: (f: number) => number[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const f = i / segments;
    pos.push(...edgesAt(f));
    uv.push(f * uRepeat, 0, f * uRepeat, 1);
  }
  for (let i = 0; i < segments; i++) {
    const k = i * 2;
    idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
