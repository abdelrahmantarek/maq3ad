import * as THREE from 'three';

/** Band between two concentric ellipses at (possibly) different heights. */
export function ellipseBand(
  a1: number, b1: number, y1: number,
  a2: number, b2: number, y2: number,
  t0 = 0, t1 = Math.PI * 2, segments = 160, uRepeat = 1,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const f = i / segments;
    const t = t0 + (t1 - t0) * f;
    const c = Math.cos(t);
    const s = Math.sin(t);
    pos.push(a1 * c, y1, b1 * s, a2 * c, y2, b2 * s);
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
