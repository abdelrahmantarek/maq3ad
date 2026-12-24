import * as THREE from 'three';
import { palette } from './palette';

export const PITCH = { length: 105, width: 68 };

export function pitchTexture(): THREE.CanvasTexture {
  const scale = 16; // px per metre
  const marginX = 9;
  const marginZ = 7;
  const W = (PITCH.length + marginX * 2) * scale;
  const H = (PITCH.width + marginZ * 2) * scale;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = palette.pitch.surround;
  ctx.fillRect(0, 0, W, H);

  const ox = marginX * scale;
  const oz = marginZ * scale;
  const stripes = 18;
  const stripeW = (PITCH.length * scale) / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = palette.pitch.stripes[i % 2];
    ctx.fillRect(ox + i * stripeW, oz, stripeW + 1, PITCH.width * scale);
  }

  const m = (v: number) => v * scale;
  ctx.strokeStyle = palette.pitch.lines;
  ctx.fillStyle = palette.pitch.lines;
  ctx.lineWidth = Math.max(2, m(0.14));
  const cx = ox + m(PITCH.length / 2);
  const cz = oz + m(PITCH.width / 2);

  ctx.strokeRect(ox, oz, m(PITCH.length), m(PITCH.width));
  ctx.beginPath();
  ctx.moveTo(cx, oz);
  ctx.lineTo(cx, oz + m(PITCH.width));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cz, m(9.15), 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cz, m(0.35), 0, Math.PI * 2);
  ctx.fill();

  for (const side of [0, 1]) {
    const dir = side === 0 ? 1 : -1;
    const gx = side === 0 ? ox : ox + m(PITCH.length);
    ctx.strokeRect(Math.min(gx, gx + dir * m(16.5)), cz - m(20.16), m(16.5), m(40.32));
    ctx.strokeRect(Math.min(gx, gx + dir * m(5.5)), cz - m(9.16), m(5.5), m(18.32));
    const spot = gx + dir * m(11);
    ctx.beginPath();
    ctx.arc(spot, cz, m(0.3), 0, Math.PI * 2);
    ctx.fill();
    const half = Math.acos(5.5 / 9.15);
    ctx.beginPath();
    if (side === 0) ctx.arc(spot, cz, m(9.15), -half, half);
    else ctx.arc(spot, cz, m(9.15), Math.PI - half, Math.PI + half);
    ctx.stroke();
  }
  for (const [x, z, start] of [
    [ox, oz, 0],
    [ox + m(PITCH.length), oz, Math.PI / 2],
    [ox + m(PITCH.length), oz + m(PITCH.width), Math.PI],
    [ox, oz + m(PITCH.width), (Math.PI * 3) / 2],
  ] as const) {
    ctx.beginPath();
    ctx.arc(x, z, m(1), start, start + Math.PI / 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function pitchPlaneSize(): [number, number] {
  return [PITCH.length + 18, PITCH.width + 14];
}

export function ledTexture(text: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = palette.led.base;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = '700 40px system-ui, "Segoe UI", Tahoma, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  const slots = 4;
  for (let i = 0; i < slots; i++) {
    ctx.fillStyle = i % 2 === 0 ? palette.led.text : accent;
    ctx.fillText(text, (canvas.width / slots) * (i + 0.5), 34);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

export function facadeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = palette.facade.base;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++) {
    const x = i * 32;
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    palette.facade.fins.forEach((color, k) => grad.addColorStop(k / 2, color));
    ctx.fillStyle = grad;
    ctx.fillRect(x + 12, 14, 6, 228);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(40, 1);
  return tex;
}

export interface ScoreboardInfo {
  home: string;
  away: string;
  homeColor: string;
  awayColor: string;
}

export class Scoreboard {
  readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly canvas: HTMLCanvasElement;
  private lastMinute = -1;
  private readonly info: ScoreboardInfo;

  constructor(info: ScoreboardInfo) {
    this.info = info;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1024;
    this.canvas.height = 384;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.draw(0);
  }

  update(matchSeconds: number): void {
    const minute = Math.floor(matchSeconds / 60) % 90;
    if (minute !== this.lastMinute) this.draw(minute);
  }

  private draw(minute: number): void {
    this.lastMinute = minute;
    const { ctx, canvas, info } = this;
    ctx.fillStyle = palette.scoreboard.base;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillStyle = info.homeColor;
    ctx.fillRect(40, 60, 24, 150);
    ctx.fillStyle = info.awayColor;
    ctx.fillRect(canvas.width - 64, 60, 24, 150);
    ctx.fillStyle = palette.scoreboard.text;
    ctx.font = '800 150px system-ui, "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('0 : 0', canvas.width / 2, 140);
    ctx.font = '700 64px system-ui, "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(info.home, 230, 140);
    ctx.fillText(info.away, canvas.width - 230, 140);
    ctx.fillStyle = palette.scoreboard.clock;
    ctx.font = '700 72px system-ui, "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(`${String(minute).padStart(2, '0')}'`, canvas.width / 2, 300);
    this.texture.needsUpdate = true;
  }
}

export function goal(x: number, facing: 1 | -1): THREE.Group {
  const group = new THREE.Group();
  const { frame, net: netColor, netOpacity } = palette.goal;
  const mat = new THREE.MeshBasicMaterial({ color: frame });
  const w = 7.32;
  const h = 2.44;
  const d = 2;
  const post = (len: number) => new THREE.CylinderGeometry(0.07, 0.07, len, 8);
  const add = (geo: THREE.BufferGeometry, px: number, py: number, pz: number, rx = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(px, py, pz);
    mesh.rotation.set(rx, 0, rz);
    group.add(mesh);
  };
  add(post(h), 0, h / 2, -w / 2);
  add(post(h), 0, h / 2, w / 2);
  add(post(w), 0, h, 0, Math.PI / 2);
  add(post(w), -d * facing, 0.05, 0, Math.PI / 2);
  add(post(d), (-d / 2) * facing, 0.05, -w / 2, 0, Math.PI / 2);
  add(post(d), (-d / 2) * facing, 0.05, w / 2, 0, Math.PI / 2);
  const net = new THREE.Mesh(
    new THREE.BoxGeometry(d, h, w),
    new THREE.MeshBasicMaterial({ color: netColor, wireframe: true, transparent: true, opacity: netOpacity }),
  );
  net.position.set((-d / 2) * facing, h / 2, 0);
  group.add(net);
  group.position.x = x;
  return group;
}
