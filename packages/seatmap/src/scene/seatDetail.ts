import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Block, Layout } from '../domain/layout';
import { palette } from './palette';

export type SeatMark = 'none' | 'check' | 'selected' | 'dot';

/** Leans marks and row labels back towards a camera looking down at the stand. */
const LEAN = -0.6;

/** Places instance k of a mesh in a seat; see StadiumScene.placeInSeat. */
type Place = (mesh: THREE.InstancedMesh, k: number, seat: number) => void;

function shade(geo: THREE.BufferGeometry, level: number): THREE.BufferGeometry {
  const flat = geo.index ? geo.toNonIndexed() : geo;
  flat.deleteAttribute('uv');
  const count = flat.getAttribute('position').count;
  flat.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).fill(level), 3));
  return flat;
}

/** An armchair: a rounded back, and a wider base with armrests around a cushion. */
export function chairGeometry(): THREE.BufferGeometry {
  const back = new THREE.Shape();
  const w = 0.185;
  const top = 0.56;
  const r = 0.11;
  back.moveTo(-w, 0.12).lineTo(w, 0.12).lineTo(w, top - r);
  back.quadraticCurveTo(w, top, w - r, top).lineTo(-w + r, top);
  back.quadraticCurveTo(-w, top, -w, top - r).lineTo(-w, 0.12);
  const backGeo = new THREE.ExtrudeGeometry(back, {
    depth: 0.05, curveSegments: 3, bevelSegments: 1, bevelSize: 0.022, bevelThickness: 0.03,
  });
  backGeo.rotateX(-0.12).translate(0, 0, -0.17);

  const base = new THREE.Shape();
  const o = 0.222;
  const i = 0.15;
  base.moveTo(-o, 0.04).quadraticCurveTo(-o, 0, -o + 0.04, 0).lineTo(o - 0.04, 0).quadraticCurveTo(o, 0, o, 0.04);
  base.lineTo(o, 0.24).lineTo(o - 0.02, 0.265).lineTo(i + 0.01, 0.265).lineTo(i, 0.18);
  base.lineTo(-i, 0.18).lineTo(-i - 0.01, 0.265).lineTo(-o + 0.02, 0.265).lineTo(-o, 0.24).lineTo(-o, 0.04);
  const baseGeo = new THREE.ExtrudeGeometry(base, {
    depth: 0.3, curveSegments: 1, bevelSegments: 1, bevelSize: 0.012, bevelThickness: 0.02,
  });
  baseGeo.translate(0, 0, -0.12);

  return mergeGeometries([shade(backGeo, palette.chair.backLevel), shade(baseGeo, palette.chair.baseLevel)]);
}

function markTexture(mark: SeatMark): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  g.lineCap = g.lineJoin = 'round';
  if (mark === 'dot') {
    g.fillStyle = palette.mark.dot;
    g.beginPath();
    g.arc(64, 64, 26, 0, Math.PI * 2);
    g.fill();
  } else {
    if (mark === 'selected') {
      g.fillStyle = palette.mark.selected.edge;
      g.beginPath();
      g.roundRect(2, 2, 124, 124, 30);
      g.fill();
      g.fillStyle = palette.mark.selected.gap;
      g.beginPath();
      g.roundRect(9, 9, 110, 110, 24);
      g.fill();
      g.fillStyle = palette.mark.selected.fill;
      g.beginPath();
      g.roundRect(16, 16, 96, 96, 18);
      g.fill();
    }
    g.strokeStyle = palette.mark.tick;
    g.lineWidth = 13;
    g.beginPath();
    g.moveTo(42, 66);
    g.lineTo(58, 82);
    g.lineTo(88, 48);
    g.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/**
 * Real chairs for the stand being looked at. The rest of the stadium keeps
 * plain boxes: at that distance nobody can tell, and phones can draw them all.
 */
export class SeatDetail {
  readonly group = new THREE.Group();
  /** Blocks currently drawn with chairs. */
  blocks: Block[] = [];

  private seats: number[] = [];
  private readonly chairs: THREE.InstancedMesh;
  private readonly marks: Record<Exclude<SeatMark, 'none'>, THREE.InstancedMesh>;
  private readonly labels: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly layout: Layout;
  private readonly place: Place;

  constructor(layout: Layout, chair: THREE.BufferGeometry, place: Place, capacity: number) {
    this.layout = layout;
    this.place = place;
    this.chairs = new THREE.InstancedMesh(chair, new THREE.MeshLambertMaterial({ vertexColors: true }), capacity);
    const mark = (name: SeatMark, width: number, height: number, max: number) => {
      const geo = new THREE.PlaneGeometry(width, height);
      const lift = name === 'selected' ? 0.3 : 0.12;
      geo.translate(0, 0, lift).rotateX(LEAN).translate(0, name === 'selected' ? 0.3 : 0.32, 0);
      const material = new THREE.MeshBasicMaterial({ map: markTexture(name), transparent: true, depthWrite: false });
      return new THREE.InstancedMesh(geo, material, max);
    };
    this.marks = {
      check: mark('check', 0.42, 0.42, 64),
      selected: mark('selected', 0.54, 0.66, 64),
      dot: mark('dot', 0.46, 0.46, capacity),
    };
    this.labels = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }),
    );
    for (const mesh of [this.chairs, ...Object.values(this.marks)]) {
      mesh.count = 0;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
    this.labels.visible = false;
    this.group.add(this.labels);
  }

  /** Draws these blocks with chairs, as many whole blocks as fit. */
  show(blocks: Block[]): void {
    this.seats = [];
    this.blocks = [];
    for (const block of blocks) {
      if (this.seats.length + block.seatCount > this.chairs.instanceMatrix.count) break;
      this.blocks.push(block);
      for (let i = 0; i < block.seatCount; i++) this.seats.push(block.seatStart + i);
    }
    this.seats.forEach((seat, k) => this.place(this.chairs, k, seat));
    this.chairs.count = this.seats.length;
    this.chairs.instanceMatrix.needsUpdate = true;
    this.labels.visible = false;
  }

  paint(colorOf: (seat: number) => THREE.Color, markOf: (seat: number) => SeatMark): void {
    for (const mesh of Object.values(this.marks)) mesh.count = 0;
    this.seats.forEach((seat, k) => {
      this.chairs.setColorAt(k, colorOf(seat));
      const name = markOf(seat);
      if (name === 'none') return;
      const mesh = this.marks[name];
      if (mesh.count < mesh.instanceMatrix.count) this.place(mesh, mesh.count++, seat);
    });
    if (this.chairs.instanceColor) this.chairs.instanceColor.needsUpdate = true;
    for (const mesh of Object.values(this.marks)) mesh.instanceMatrix.needsUpdate = true;
  }

  /** Row names in the aisles on both sides of a block. */
  label(block: Block, aisle: number, font: string, nameOf: (row: number) => string): void {
    const cell = { w: 160, h: 64 };
    const rows = block.rows.length;
    const canvas = document.createElement('canvas');
    canvas.width = cell.w;
    canvas.height = cell.h * rows;
    const g = canvas.getContext('2d') as CanvasRenderingContext2D;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `600 38px ${font}`;
    const parts: THREE.BufferGeometry[] = [];
    const { pos, rotY } = this.layout;
    block.rows.forEach(({ row, seatStart, count }, k) => {
      g.fillStyle = palette.rowLabel.base;
      g.beginPath();
      g.roundRect(4, k * cell.h + 6, cell.w - 8, cell.h - 12, 12);
      g.fill();
      g.fillStyle = palette.rowLabel.text;
      g.fillText(nameOf(row), cell.w / 2, (k + 0.5) * cell.h + 2);

      for (const [seat, next, side] of [
        [seatStart, seatStart + 1, -1],
        [seatStart + count - 1, seatStart + count - 2, 1],
      ]) {
        // Away from the seat's neighbour, or to its own side in a row of one.
        const dx = count > 1 ? pos[seat * 3] - pos[next * 3] : (side * Math.cos(rotY[seat])) / 2;
        const dz = count > 1 ? pos[seat * 3 + 2] - pos[next * 3 + 2] : (-side * Math.sin(rotY[seat])) / 2;
        const step = Math.hypot(dx, dz) || 1;
        const out = (step + aisle) / 2 / step;
        const plane = new THREE.PlaneGeometry(1.15, 0.46);
        const uv = plane.getAttribute('uv');
        for (let v = 0; v < uv.count; v++) uv.setY(v, 1 - (k + 1 - uv.getY(v)) / rows);
        plane.rotateX(LEAN).rotateY(rotY[seat]);
        plane.translate(pos[seat * 3] + dx * out, pos[seat * 3 + 1] + 0.3, pos[seat * 3 + 2] + dz * out);
        parts.push(plane);
      }
    });
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    this.labels.geometry.dispose();
    this.labels.geometry = mergeGeometries(parts);
    this.labels.material.map?.dispose();
    this.labels.material.map = texture;
    this.labels.material.needsUpdate = true;
    this.labels.visible = true;
  }
}
