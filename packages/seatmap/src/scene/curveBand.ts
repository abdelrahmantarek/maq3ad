import * as THREE from 'three';
import { arcLengthAt, buildEllipseTable } from '../domain/geometry';
import type { Block } from '../domain/layout';
import type { ArcEdge, Stand } from '../domain/shape';

type Edge = Stand['edge'];

/** A line along a stand: `offset` metres behind its inner edge, `y` metres up. */
export interface Rail {
  offset: number;
  y: number;
}

const FULL_TURN = Math.PI * 2;
/** Quads in a band that goes all the way round. */
const RING_SEGMENTS = 160;

/** The part of a full turn that an edge covers; nothing for a straight one. */
export const turnOf = (edge: Edge): number =>
  edge.type === 'line' ? 0 : edge.span ? (edge.span[1] - edge.span[0]) / FULL_TURN : 1;

/** A place along an edge, from its first end (f = 0) to its last (f = 1). */
export function edgePoint(edge: Edge, offset: number, f: number): { x: number; z: number } {
  if (edge.type === 'line') {
    const along = (f - 0.5) * edge.length;
    return { x: edge.x - edge.nz * along + edge.nx * offset, z: edge.z + edge.nx * along + edge.nz * offset };
  }
  const [t0, t1] = edge.span ?? [0, FULL_TURN];
  const t = t0 + (t1 - t0) * f;
  return { x: (edge.a + offset) * Math.cos(t) + edge.cx, z: (edge.b + offset) * Math.sin(t) + edge.cz };
}

/** The same edge, going on for this many metres beyond its first end and its last. */
export function stretched(edge: Edge, first: number, last: number): Edge {
  if (edge.type === 'line') {
    const shift = (last - first) / 2;
    return { ...edge, x: edge.x - edge.nz * shift, z: edge.z + edge.nx * shift, length: edge.length + first + last };
  }
  if (!edge.span) return edge;
  const { a, b, span } = edge;
  const turn = (metres: number, t: number) => metres / Math.hypot(a * Math.sin(t), b * Math.cos(t));
  return { ...edge, span: [span[0] - turn(first, span[0]), span[1] + turn(last, span[1])] };
}

/** Length of an edge at an offset (m). */
export function edgeLength(edge: Edge, offset: number): number {
  if (edge.type === 'line') return edge.length;
  const table = buildEllipseTable(edge.a + offset, edge.b + offset);
  return edge.span ? arcLengthAt(table, edge.span[1]) - arcLengthAt(table, edge.span[0]) : table.length;
}

/** Band along a whole edge, between two rails. `u` is the part of a picture on it, from end to end. */
export function edgeBand(
  edge: Edge,
  near: Rail,
  far: Rail,
  u: [number, number] = [0, 1],
  ringSegments = RING_SEGMENTS,
): THREE.BufferGeometry {
  const segments = Math.max(1, Math.ceil(ringSegments * turnOf(edge)));
  return strip(segments, u, (f) => {
    const [p, q] = [edgePoint(edge, near.offset, f), edgePoint(edge, far.offset, f)];
    return [p.x, near.y, p.z, q.x, far.y, q.z];
  });
}

/** Everything inside an ellipse, on the ground. */
export function ellipseDisc({ cx, cz, a, b }: ArcEdge, offset: number): THREE.BufferGeometry {
  return strip(RING_SEGMENTS, [0, 1], (f) => {
    const [c, s] = [Math.cos(FULL_TURN * f), Math.sin(FULL_TURN * f)];
    return [cx + 0.01 * c, 0, cz + 0.01 * s, cx + (a + offset) * c, 0, cz + (b + offset) * s];
  });
}

/** An upright wall across the end of a stand (f = 0 or 1), as wide and as high as its outline. */
export function endWall(edge: Edge, f: 0 | 1, outline: Rail[]): THREE.BufferGeometry {
  const geometry = new THREE.ShapeGeometry(new THREE.Shape(outline.map(({ offset, y }) => new THREE.Vector2(offset, y))));
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const { x, z } = edgePoint(edge, position.getX(i), f);
    position.setXYZ(i, x, position.getY(i), z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** The part of a block between two offsets from its inner edge, at (possibly) different heights. */
export function blockBand(
  at: Block['at'],
  near: Rail,
  far: Rail,
  margin: Block['margin'],
  segments = 6,
): THREE.BufferGeometry {
  const [m, n] = [margin(near.offset), margin(far.offset)];
  return strip(segments, [0, 1], (f) => {
    const [p, q] = [at(near.offset, m + (1 - 2 * m) * f), at(far.offset, n + (1 - 2 * n) * f)];
    return [p.x, near.y, p.z, q.x, far.y, q.z];
  });
}

/** A flat strip on the ground between two lines with as many corners each. */
export function ribbon(near: { x: number; z: number }[], far: { x: number; z: number }[], y: number): THREE.BufferGeometry {
  const last = near.length - 1;
  return strip(last, [0, 1], (f) => {
    const [p, q] = [near[Math.round(f * last)], far[Math.round(f * last)]];
    return [p.x, y, p.z, q.x, y, q.z];
  });
}

/** A strip of quads; `edgesAt` gives a point of its first edge and one of its second, `f` along the strip. */
function strip(segments: number, [u0, u1]: [number, number], edgesAt: (f: number) => number[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const f = i / segments;
    pos.push(...edgesAt(f));
    const u = u0 + (u1 - u0) * f;
    uv.push(u, 0, u, 1);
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
