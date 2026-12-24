import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SEAT_FREE, SEAT_MINE, SEAT_SOLD, type Block, type Layout } from '../domain/layout';
import { onLight } from '../colour';
import { hash01 } from '../domain/rng';
import { seatingOf, type StadiumShape } from '../domain/shape';
import { ledTexture, Scoreboard } from './builders';
import { Company } from './company';
import { blockBand } from './curveBand';
import { buildEnvironment } from './environment';
import {
  BLOCK_LIMITS,
  BLOCK_NEAREST,
  blockApproach,
  blockDistance,
  blockRadius,
  distancesAround,
  extentOf,
  EYE_HEIGHT,
  fingerDistance,
  HOME_LOOK,
  homePosition,
  homeView,
  nearPlane,
  ORBIT_FOV,
  PUSH_ZOOM,
  pushShare,
  scaleOf,
  SEAT_FOV_MAX,
  SEAT_FOV_MIN,
  seatFov,
  stadiumLimits,
  stadiumReach,
  tourLook,
  tourPosition,
  zoomBetween,
  type Extent,
  type HomeView,
  type ViewMode,
} from './framing';
import { MatchSim } from './match';
import { palette } from './palette';
import { chairGeometry, SeatDetail, type SeatMark } from './seatDetail';
import { buildLedRibbon, buildPitch, buildScoreboards, buildStands } from './structure';

export type { ViewMode };

export interface SceneTeam {
  /** Letters for the scoreboard. */
  short: string;
  colors: readonly [string, string];
}

export interface SceneConfig {
  shape: StadiumShape;
  /** What is on offer. Blocks of any other category are there to look at only. */
  categories: readonly { id: number; color: string }[];
  home: SceneTeam;
  away: SceneTeam;
  /** CSS font family of the row labels. */
  font: string;
  /** Whether to do without movement; what the visitor's system asks for unless told otherwise. */
  reducedMotion?: boolean;
}

export interface SceneEvents {
  onBlockHover(block: number | null, x: number, y: number): void;
  onBlockPick(block: number): void;
  onSeatHover(seat: number | null, x: number, y: number): void;
  onSeatPick(seat: number): void;
  /** A finger landed on seats that are too small to tell apart, around this one. */
  onSeatApproach(seat: number): void;
  /** The seats of the open block have become large enough for a finger, or no longer are. */
  onCloseChange(close: boolean): void;
  onAutoRotateChange(on: boolean): void;
  rowLabel(row: number): string;
}

interface Tween {
  t: number;
  duration: number;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromLook: THREE.Vector3;
  toLook: THREE.Vector3;
  fromFov: number;
  toFov: number;
  /** Whether the picture is centred between the panels again on the way. */
  reframe: boolean;
  done: () => void;
}

/** Blocks this close to the open one are drawn with real chairs (m). */
const DETAIL_RADIUS = 27;
const DETAIL_SEATS = 4000;
/** Seats this close to each other are moved between, not flown to (m). */
const BESIDE = 6;
/** Supporters this close to the visitor's seat are drawn in more detail (m). */
const COMPANY = 4.5;
/** Supporters who can still arrive while the stadium is open. */
const SPARE_CROWD = 4096;

const COLOR_SOLD = new THREE.Color(palette.seat.sold);
const COLOR_DIM = new THREE.Color(palette.seat.dim);
const COLOR_MINE = new THREE.Color(palette.seat.mine);
const COLOR_BASKET = new THREE.Color(palette.seat.basket);
/** Chairs up close; the colours above are for boxes seen from afar. */
const CHAIR_SOLD = new THREE.Color(palette.chair.sold);
const CHAIR_CHOSEN = new THREE.Color(palette.chair.chosen);
const CHAIR_MINE = new THREE.Color(palette.chair.mine);

const HAZE = new THREE.Color(palette.crowd.haze);
const SKIN = palette.crowd.skin.map((c) => new THREE.Color(c));

/** A box standing on y, without the bottom face nobody can see. */
function openBox(w: number, h: number, d: number, y: number): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.translate(0, y + h / 2, 0);
  const index = geo.getIndex();
  // Faces come in groups of six indices: +x, -x, +y, -y, +z, -z.
  if (index) geo.setIndex([...index.array].filter((_, i) => Math.floor(i / 6) !== 3));
  geo.clearGroups();
  return geo;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class StadiumScene {
  mode: ViewMode = 'stadium';
  activeBlock = -1;
  activeSeat = -1;
  /** Resolves once the stadium has been drawn and can be clicked. */
  readonly ready: Promise<void>;

  private readonly container: HTMLElement;
  private readonly layout: Layout;
  private readonly venue: SceneConfig;
  private readonly seating: { seatWidth: number; aisle: number };
  /** How much larger than usual the stadium is, for everything measured from outside it. */
  private readonly extent: Extent;
  private readonly scale: number;
  private readonly tourLook: THREE.Vector3;
  private readonly status: Uint8Array;
  private readonly events: SceneEvents;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(50, 1, 0.3, 4000);
  private readonly controls: OrbitControls;
  private readonly raycaster = new THREE.Raycaster();
  private readonly seats: THREE.InstancedMesh;
  private readonly blockHits: THREE.Mesh[] = [];
  private readonly cursor: THREE.InstancedMesh;
  private readonly crowdMaterial = new THREE.MeshLambertMaterial();
  private readonly crowdGroup = new THREE.Group();
  private readonly company = new Company(this.crowdGroup, this.crowdMaterial);
  /** Places in the crowd of those the company stands in for. */
  private gathered: number[] = [];
  /** All of the crowd is waiting to be drawn anew: marking parts of it would leave the rest out. */
  private crowdPending = false;
  private readonly crowdColors: THREE.Color[][];
  private readonly crowd: { bodies: THREE.InstancedMesh; heads: THREE.InstancedMesh; seats: number[] };
  private readonly detail: SeatDetail;
  private readonly match: MatchSim;
  private readonly scoreboard: Scoreboard;
  private readonly led: THREE.CanvasTexture;
  private readonly categoryColors = new Map<number, THREE.Color>();
  private readonly timer = new THREE.Timer();
  private readonly resizeObserver: ResizeObserver;
  private readonly reducedMotion: boolean;

  private basket = new Set<number>();
  private filter = new Set<number>();
  private tween: Tween | null = null;
  private readonly look = HOME_LOOK.clone();
  private yaw = 0;
  private pitch = 0;
  private hoverBlock = -1;
  private hoverSeat = -1;
  private autoRotate: boolean;
  private tourAngle = -1;
  private tourStart = 0;
  private pointerDown: { x: number; y: number; id: number } | null = null;
  /** Seats selected in the block view but not confirmed yet. */
  private selection: number[] = [];
  /** Whether seats are large enough for a finger. */
  private close = false;
  /** How far from its centre the current view can be pushed (m). */
  private reach = 0;
  /** Pointers currently held down on the stadium. */
  private readonly held = new Map<number, { x: number; y: number }>();
  /** How much of their own colour the supporters show right now. */
  private presence = palette.crowd.presence.stadium;
  /** Pixels covered by panels at the top and bottom of the screen. */
  private insets = { top: 0, bottom: 0 };
  /** How far down the picture's centre belongs, to sit between the panels (px). */
  private framing = 0;
  private reframe = false;
  private viewShift = 0;
  private home: HomeView = { look: HOME_LOOK.clone(), distance: 0, turn: 0, lift: 0 };
  /** How far the whole stadium needs the camera to be, on a screen where that differs by the side it is seen from. */
  private around: ((turn: number) => number) | null = null;
  private disposed = false;
  private frame = 0;

  constructor(container: HTMLElement, layout: Layout, venue: SceneConfig, status: Uint8Array, events: SceneEvents) {
    this.container = container;
    this.layout = layout;
    this.venue = venue;
    this.status = status;
    this.events = events;
    this.reducedMotion = venue.reducedMotion ?? window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.seating = seatingOf(venue.shape);
    this.extent = extentOf(layout);
    this.scale = scaleOf(this.extent);
    this.tourLook = tourLook(this.extent);
    this.autoRotate = !this.reducedMotion;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.autoRotateSpeed = 0.5;
    this.controls.addEventListener('start', () => this.stopAutoRotate());
    this.applyControlLimits();

    for (const c of venue.categories) {
      this.categoryColors.set(c.id, new THREE.Color(onLight(c.color)));
      this.filter.add(c.id);
    }

    buildEnvironment(this.scene, this.extent);
    buildPitch(this.scene, venue.shape);
    buildStands(this.scene, venue.shape);
    this.seats = this.buildSeats();
    this.crowdColors = [venue.home.colors, venue.away.colors, palette.crowd.neutral].map((set) =>
      set.map((c) => new THREE.Color(c)),
    );
    this.crowd = this.buildCrowd();
    this.buildBlockHits();

    const chair = chairGeometry();
    this.detail = new SeatDetail(layout, chair, (mesh, k, seat) => this.placeInSeat(mesh, k, seat), DETAIL_SEATS);
    this.scene.add(this.detail.group);

    // Just bigger than a chair, to cover the one under the mouse.
    const cursorGeo = chair.clone().scale(1.05, 1.05, 1.05);
    this.cursor = new THREE.InstancedMesh(cursorGeo, new THREE.MeshLambertMaterial({ vertexColors: true }), 1);
    this.cursor.count = 0;
    this.cursor.frustumCulled = false;
    this.scene.add(this.cursor);

    this.match = new MatchSim(venue.home.colors[0], venue.away.colors[0]);
    this.scene.add(this.match.group);

    this.scoreboard = new Scoreboard({
      home: venue.home.short,
      away: venue.away.short,
      homeColor: venue.home.colors[0],
      awayColor: venue.away.colors[0],
    });
    buildScoreboards(this.scene, venue.shape, this.scoreboard.texture);

    this.led = ledTexture('MAQ3AD', venue.home.colors[0]);
    buildLedRibbon(this.scene, venue.shape, this.led);

    this.bindPointer();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.camera.position.copy(homePosition(this.camera.aspect, this.home));
    this.controls.target.copy(this.home.look);
    this.controls.update();
    this.ready = this.start();
  }

  /**
   * Compiles shaders ahead of the first frame so the page stays responsive
   * while it opens. If that fails or stalls they compile on that frame instead.
   */
  private async start(): Promise<void> {
    const timeout = new Promise((resolve) => window.setTimeout(resolve, 4000));
    await Promise.race([this.renderer.compileAsync(this.scene, this.camera), timeout]).catch(() => undefined);
    if (this.disposed) return;
    this.render();
    this.renderer.setAnimationLoop(() => this.render());
  }

  // ---------------------------------------------------------------- building

  /**
   * Puts instance k in a seat, facing the pitch. Writes the matrix directly:
   * going through Object3D for ~75,000 instances is noticeable on phones.
   */
  private placeInSeat(mesh: THREE.InstancedMesh, k: number, seat: number): void {
    const { pos, rotY } = this.layout;
    const cos = Math.cos(rotY[seat]);
    const sin = Math.sin(rotY[seat]);
    const m = mesh.instanceMatrix.array;
    const o = k * 16;
    m[o] = cos;
    m[o + 1] = 0;
    m[o + 2] = -sin;
    m[o + 3] = 0;
    m[o + 4] = 0;
    m[o + 5] = 1;
    m[o + 6] = 0;
    m[o + 7] = 0;
    m[o + 8] = sin;
    m[o + 9] = 0;
    m[o + 10] = cos;
    m[o + 11] = 0;
    m[o + 12] = pos[seat * 3];
    m[o + 13] = pos[seat * 3 + 1];
    m[o + 14] = pos[seat * 3 + 2];
    m[o + 15] = 1;
  }

  private buildSeats(): THREE.InstancedMesh {
    const geo = openBox(0.44, 0.42, 0.44, 0);
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial(), this.layout.seatCount);
    for (let i = 0; i < this.layout.seatCount; i++) {
      this.placeInSeat(mesh, i, i);
      mesh.setColorAt(i, this.colorFor(i));
    }
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return mesh;
  }

  /** Whether a seat belongs to a category this match sells. */
  private offered(seat: number): boolean {
    return this.categoryColors.has(this.layout.blocks[this.layout.seatBlock[seat]].category);
  }

  /** Taken by a supporter. The server also counts seats that are not on sale as taken, but nobody sits there. */
  private occupied(seat: number): boolean {
    return this.status[seat] === SEAT_SOLD && this.offered(seat);
  }

  /** Supporters occupy the seats that were already sold. */
  private buildCrowd(): { bodies: THREE.InstancedMesh; heads: THREE.InstancedMesh; seats: number[] } {
    const sold: number[] = [];
    for (let i = 0; i < this.layout.seatCount; i++) if (this.occupied(i)) sold.push(i);
    const capacity = Math.min(this.layout.seatCount, sold.length + SPARE_CROWD);

    const bodies = new THREE.InstancedMesh(openBox(0.36, 0.52, 0.24, 0.42), this.crowdMaterial, capacity);
    const heads = new THREE.InstancedMesh(openBox(0.23, 0.25, 0.23, 0.95), this.crowdMaterial, capacity);
    heads.instanceMatrix = bodies.instanceMatrix;
    bodies.instanceMatrix.onUpload(() => {
      this.crowdPending = false;
    });
    bodies.frustumCulled = false;
    heads.frustumCulled = false;
    this.crowdGroup.add(bodies, heads);
    this.scene.add(this.crowdGroup);
    const crowd = { bodies, heads, seats: sold };
    sold.forEach((seat, k) => this.seatPerson(crowd, k, seat));
    bodies.count = heads.count = sold.length;
    return crowd;
  }

  private seatPerson({ bodies, heads }: { bodies: THREE.InstancedMesh; heads: THREE.InstancedMesh }, k: number, seat: number): void {
    const { shirt, skin } = this.lookOf(seat);
    this.placeInSeat(bodies, k, seat);
    heads.setColorAt(k, skin);
    bodies.setColorAt(k, shirt);
  }

  /** What somebody in this seat looks like: always the same. */
  private lookOf(seat: number): { shirt: THREE.Color; skin: THREE.Color; hair: number } {
    const r = hash01(7, seat);
    const [home, away, neutral] = this.crowdColors;
    const colors = this.layout.blocks[this.layout.seatBlock[seat]].away ? away : home;
    return {
      shirt: r < 0.72 ? colors[r < 0.5 ? 0 : 1] : neutral[Math.floor(r * 97) % neutral.length],
      skin: SKIN[Math.floor(hash01(11, seat) * SKIN.length)],
      hair: hash01(13, seat),
    };
  }

  /** Has the people around a seat stand out from the crowd in detail; around no seat, -1, all go back into it. */
  private gather(around: number): void {
    const { bodies, seats } = this.crowd;
    const { pos } = this.layout;
    const matrix = bodies.instanceMatrix;
    const place = (mesh: THREE.InstancedMesh, k: number, seat: number) => this.placeInSeat(mesh, k, seat);
    const touched = new Set(this.gathered);
    for (const k of this.gathered) if (k < seats.length) place(bodies, k, seats[k]);
    this.gathered = [];
    if (around >= 0) {
      const [x, y, z] = [pos[around * 3], pos[around * 3 + 1], pos[around * 3 + 2]];
      const near: [k: number, distance: number][] = [];
      seats.forEach((seat, k) => {
        const distance = Math.hypot(pos[seat * 3] - x, pos[seat * 3 + 1] - y, pos[seat * 3 + 2] - z);
        if (distance < COMPANY) near.push([k, distance]);
      });
      this.gathered = near.sort((a, b) => a[1] - b[1]).slice(0, Company.most).map(([k]) => k);
    }
    this.company.seat(this.gathered.map((k) => seats[k]), place, (seat) => this.lookOf(seat));
    for (const k of this.gathered) {
      matrix.array.fill(0, k * 16, k * 16 + 15);
      touched.add(k);
    }
    // The crowd is large, and only a few of it have moved.
    if (!this.crowdPending) for (const k of touched) matrix.addUpdateRange(k * 16, 16);
    if (touched.size > 0) matrix.needsUpdate = true;
  }

  /** Lets supporters in or out of seats that were sold or given back. */
  private updateCrowd(changed: readonly number[]): void {
    const { bodies, heads, seats } = this.crowd;
    this.gather(-1);
    const leaving = new Set(changed.filter((seat) => !this.occupied(seat)));
    for (let k = seats.length - 1; k >= 0 && leaving.size > 0; k--) {
      if (!leaving.delete(seats[k])) continue;
      const last = seats.pop() as number;
      if (k === seats.length) continue;
      seats[k] = last;
      this.seatPerson(this.crowd, k, last);
    }
    for (const seat of changed) {
      if (!this.occupied(seat) || seats.length >= bodies.instanceMatrix.count) continue;
      this.seatPerson(this.crowd, seats.length, seat);
      seats.push(seat);
    }
    bodies.count = heads.count = seats.length;
    if (this.mode === 'seat') this.gather(this.activeSeat);
    this.crowdPending = true;
    for (const { instanceMatrix, instanceColor } of [bodies, heads]) {
      instanceMatrix.clearUpdateRanges();
      instanceMatrix.needsUpdate = true;
      if (instanceColor) instanceColor.needsUpdate = true;
    }
  }

  private buildBlockHits(): void {
    for (const block of this.layout.blocks) {
      const geo = blockBand(
        block.at,
        { offset: block.innerOffset, y: block.yMin + 0.9 },
        { offset: block.outerOffset, y: block.yMax + 1.3 },
        block.margin,
      );
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          color: palette.blockHover.color,
          transparent: true,
          opacity: palette.blockHover.opacity,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      // Drawn under the mouse only, but still there to be hit: hundreds of clear sheets cost a phone dearly.
      mesh.visible = false;
      mesh.userData.block = block.index;
      this.blockHits.push(mesh);
      this.scene.add(mesh);
    }
  }

  // ------------------------------------------------------------------ colours

  private colorFor(i: number): THREE.Color {
    const s = this.status[i];
    if (s === SEAT_MINE) return COLOR_MINE;
    if (this.basket.has(i)) return COLOR_BASKET;
    if (s !== SEAT_FREE && this.offered(i)) return COLOR_SOLD;
    const category = this.layout.blocks[this.layout.seatBlock[i]].category;
    if (!this.filter.has(category)) return COLOR_DIM;
    return this.categoryColors.get(category) ?? COLOR_DIM;
  }

  repaint(): void {
    for (let i = 0; i < this.layout.seatCount; i++) this.seats.setColorAt(i, this.colorFor(i));
    if (this.seats.instanceColor) this.seats.instanceColor.needsUpdate = true;
    this.paintDetail();
  }

  /** Repaints only the seats whose availability has changed. */
  refresh(changed: readonly number[]): void {
    for (const i of changed) this.seats.setColorAt(i, this.colorFor(i));
    if (this.seats.instanceColor) this.seats.instanceColor.needsUpdate = true;
    this.updateCrowd(changed);
    this.paintDetail();
  }

  private paintDetail(): void {
    const selected = new Set(this.selection);
    this.detail.paint(
      (i) => {
        if (this.status[i] === SEAT_MINE) return CHAIR_MINE;
        if (this.basket.has(i) || selected.has(i)) return CHAIR_CHOSEN;
        return this.status[i] === SEAT_FREE && this.offered(i) ? this.colorFor(i) : CHAIR_SOLD;
      },
      (i): SeatMark => {
        if (selected.has(i)) return 'selected';
        if (this.status[i] === SEAT_MINE) return 'dot';
        return this.basket.has(i) ? 'check' : 'none';
      },
    );
  }

  /** Swaps boxes for chairs around a block, or back to boxes for -1. */
  private showDetail(index: number): void {
    const { blocks } = this.layout;
    const active = blocks[index];
    const near = active
      ? blocks
          .map((b) => ({
            b,
            d: Math.hypot(b.center[0] - active.center[0], b.center[1] - active.center[1], b.center[2] - active.center[2]),
          }))
          .filter(({ d }) => d < DETAIL_RADIUS)
          .sort((p, q) => p.d - q.d)
          .map(({ b }) => b)
      : [];
    const { instanceMatrix } = this.seats;
    const upload = ({ seatStart, seatCount }: Block) => instanceMatrix.addUpdateRange(seatStart * 16, seatCount * 16);
    for (const block of this.detail.blocks) {
      for (let i = 0; i < block.seatCount; i++) this.placeInSeat(this.seats, block.seatStart + i, block.seatStart + i);
      upload(block);
    }
    this.detail.show(near);
    for (const block of this.detail.blocks) {
      instanceMatrix.array.fill(0, block.seatStart * 16, (block.seatStart + block.seatCount) * 16);
      upload(block);
    }
    instanceMatrix.needsUpdate = true;
    if (active) this.labelRows();
    this.paintDetail();
  }

  /** Also needed after the language changes. */
  labelRows(): void {
    const block = this.layout.blocks[this.activeBlock];
    if (block) this.detail.label(block, this.seating.aisle, this.venue.font, (row) => this.events.rowLabel(row));
  }

  setBasket(basket: Set<number>): void {
    this.basket = new Set(basket);
    this.repaint();
  }

  setFilter(filter: Set<number>): void {
    this.filter = new Set(filter);
    this.repaint();
  }

  // ------------------------------------------------------------------- camera

  private applyControlLimits(): void {
    const c = this.controls;
    if (this.mode === 'stadium') {
      Object.assign(c, stadiumLimits(this.home.distance, this.scale));
      c.autoRotate = this.autoRotate;
      c.cursor.copy(this.home.look);
      c.screenSpacePanning = false;
      this.reach = stadiumReach(this.scale);
    } else {
      Object.assign(c, BLOCK_LIMITS);
      c.autoRotate = false;
      const block = this.layout.blocks[this.activeBlock];
      if (block) {
        c.cursor.set(...block.center);
        this.reach = blockRadius(this.layout, block);
      }
      // A stand faces the camera, so it is pushed like a picture on a wall.
      c.screenSpacePanning = true;
    }
  }

  private blockDistance(): number {
    return blockDistance(this.layout, this.layout.blocks[this.activeBlock], this.seating.aisle, this.camera.aspect);
  }

  private fingerDistance(): number {
    return fingerDistance(this.seating.seatWidth, this.container.clientHeight, this.blockDistance());
  }

  /** Whether a finger can tell neighbouring seats apart from here. */
  private fingerSized(): boolean {
    return this.controls.getDistance() <= this.fingerDistance() * 1.25;
  }

  /**
   * From the opening view one finger turns the stadium. Zoomed in, it pushes
   * the picture along instead, and two fingers twist to turn it. Zooming back
   * out brings the centre back.
   */
  private updateReach(): void {
    const c = this.controls;
    const opening = this.mode === 'stadium' ? this.home.distance : this.blockDistance();
    const zoom = zoomBetween(opening, c.minDistance, c.getDistance());
    c.maxTargetRadius = this.reach * pushShare(zoom);
    c.touches.ONE = zoom > PUSH_ZOOM ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
    const close = this.mode === 'block' && this.fingerSized();
    if (close !== this.close) {
      this.close = close;
      this.events.onCloseChange(close);
    }
  }

  /** Lets the controls move the camera, and keeps as much of the stadium in the picture from every side. */
  private turnControls(): void {
    const c = this.controls;
    const from = c.getAzimuthalAngle();
    c.update();
    const to = c.getAzimuthalAngle();
    if (this.mode !== 'stadium' || !this.around || from === to) return;
    this.camera.position.sub(c.target).multiplyScalar(this.around(to) / this.around(from)).add(c.target);
  }

  private currentLook(): THREE.Vector3 {
    if (this.tween) return this.look.clone();
    if (this.mode === 'seat') return this.camera.position.clone().add(this.lookDir().multiplyScalar(20));
    return this.controls.target.clone();
  }

  private lookDir(): THREE.Vector3 {
    const cp = Math.cos(this.pitch);
    return new THREE.Vector3(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
  }

  /** Keeps the subject centred in the part of the screen panels don't cover. */
  setInsets(top: number, bottom: number): void {
    this.insets = { top, bottom };
  }

  private flyTo(pos: THREE.Vector3, look: THREE.Vector3, fov: number, done: () => void, duration = 1.25, reframe = true): void {
    const fromLook = this.currentLook();
    this.controls.enabled = false;
    this.tourAngle = -1;
    this.held.clear();
    this.tween = {
      t: 0,
      duration: this.reducedMotion ? 0.001 : duration,
      fromPos: this.camera.position.clone(),
      toPos: pos,
      fromLook,
      toLook: look,
      fromFov: this.camera.fov,
      toFov: fov,
      reframe,
      done,
    };
    this.look.copy(fromLook);
  }

  private settleOrbit(look: THREE.Vector3): void {
    this.controls.target.copy(look);
    this.applyControlLimits();
    this.updateReach();
    this.controls.enabled = true;
    this.controls.update();
  }

  flyToStadium(): void {
    this.mode = 'stadium';
    this.activeBlock = -1;
    this.activeSeat = -1;
    this.selection = [];
    this.clearHover();
    this.crowdGroup.visible = true;
    this.gather(-1);
    this.flyTo(homePosition(this.camera.aspect, this.home), this.home.look.clone(), ORBIT_FOV, () => {
      this.showDetail(-1);
      this.settleOrbit(this.home.look);
    });
  }

  /** Faces a whole block, or one seat in it from close by. Selected seats stay marked. */
  flyToBlock(index: number, selection: number[] = [], focus = -1): void {
    const block = this.layout.blocks[index];
    if (!block) return;
    const duration = this.mode === 'block' && this.activeBlock === index ? 0.55 : 1.25;
    const changed = this.activeBlock !== index;
    this.mode = 'block';
    this.activeBlock = index;
    this.activeSeat = -1;
    this.selection = selection;
    this.close = focus >= 0;
    this.crowdGroup.visible = false;
    if (changed) this.showDetail(index);
    else this.paintDetail();
    this.clearHover();
    const { pos } = this.layout;
    const opening = this.blockDistance();
    const distance = focus >= 0 ? this.fingerDistance() : opening;
    const look = new THREE.Vector3(...block.center);
    if (focus >= 0) {
      // No further than the view can be pushed from there, or it would jump back on arrival.
      const room = blockRadius(this.layout, block) * pushShare(zoomBetween(opening, BLOCK_NEAREST, distance));
      const centre = look.clone();
      look.set(pos[focus * 3], pos[focus * 3 + 1], pos[focus * 3 + 2]).sub(centre).clampLength(0, room).add(centre);
    }
    this.flyTo(look.clone().add(blockApproach(block, distance)), look, ORBIT_FOV, () => this.settleOrbit(look), duration);
  }

  /**
   * Makes a neighbouring block the open one, for a seat chosen in it. The
   * picture stays where it is, but for what the new block's limits ask for.
   */
  holdBlock(index: number, selection: number[]): void {
    const block = this.layout.blocks[index];
    if (this.mode !== 'block' || !block) {
      this.flyToBlock(index, selection);
      return;
    }
    this.activeBlock = index;
    this.selection = selection;
    this.showDetail(index);
    this.clearHover();
    const zoom = zoomBetween(this.blockDistance(), BLOCK_NEAREST, this.controls.getDistance());
    const centre = new THREE.Vector3(...block.center);
    const look = this.controls.target.clone().sub(centre).clampLength(0, blockRadius(this.layout, block) * pushShare(zoom)).add(centre);
    const shift = look.clone().sub(this.controls.target);
    if (shift.length() < 0.05) this.settleOrbit(look);
    else {
      const duration = THREE.MathUtils.clamp(shift.length() / 30, 0.25, 0.9);
      this.flyTo(this.camera.position.clone().add(shift), look, ORBIT_FOV, () => this.settleOrbit(look), duration, false);
    }
  }

  /** Marks seats as chosen, without confirming them. */
  select(selection: number[]): void {
    this.selection = selection;
    this.paintDetail();
    this.drawCursor();
  }

  /** Sits down in a seat. From one close by the visitor only moves over, and keeps looking where they did. */
  flyToSeat(index: number): void {
    if (index < 0 || index >= this.layout.seatCount) return;
    const { pos } = this.layout;
    const seated = this.mode === 'seat';
    this.mode = 'seat';
    this.activeSeat = index;
    const block = this.layout.seatBlock[index];
    const changed = this.activeBlock !== block;
    this.activeBlock = block;
    this.selection = [];
    this.crowdGroup.visible = true;
    this.gather(index);
    if (changed) this.showDetail(block);
    else this.paintDetail();
    this.clearHover();
    const eye = new THREE.Vector3(pos[index * 3], pos[index * 3 + 1] + EYE_HEIGHT, pos[index * 3 + 2]);
    const beside = seated && eye.distanceTo(this.camera.position) < BESIDE;
    if (!beside) {
      const toPitch = new THREE.Vector3(0, 0.5, 0).sub(eye);
      this.yaw = Math.atan2(toPitch.x, toPitch.z);
      this.pitch = Math.atan2(toPitch.y, Math.hypot(toPitch.x, toPitch.z));
    }
    const look = eye.clone().add(this.lookDir().multiplyScalar(20));
    this.flyTo(eye, look, beside ? this.camera.fov : seatFov(this.camera.aspect), () => undefined, beside ? 0.5 : 1.25);
  }

  setAutoRotate(on: boolean): void {
    this.autoRotate = on && !this.reducedMotion;
    if (this.mode === 'stadium') this.controls.autoRotate = this.autoRotate;
    this.events.onAutoRotateChange(this.autoRotate);
  }

  private stopAutoRotate(): void {
    if (this.autoRotate) this.setAutoRotate(false);
  }

  /** One full lap around the stadium, then back to the overview. */
  startTour(): void {
    if (this.reducedMotion) return;
    this.mode = 'stadium';
    this.activeBlock = -1;
    this.activeSeat = -1;
    this.selection = [];
    this.crowdGroup.visible = true;
    this.showDetail(-1);
    this.clearHover();
    this.tween = null;
    this.controls.enabled = false;
    this.camera.fov = ORBIT_FOV;
    this.camera.updateProjectionMatrix();
    this.tourStart = Math.atan2(this.camera.position.z, this.camera.position.x);
    this.tourAngle = 0;
  }

  get touring(): boolean {
    return this.tourAngle >= 0;
  }

  // ------------------------------------------------------------------ picking

  private bindPointer(): void {
    const el = this.renderer.domElement;
    el.style.touchAction = 'none';

    el.addEventListener('pointerdown', (e) => {
      this.held.delete(e.pointerId);
      // A second finger makes it a gesture: lifting it must not count as a tap.
      this.pointerDown = this.held.size === 0 ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null;
      if (this.touring) this.flyToStadium();
      this.held.set(e.pointerId, { x: e.clientX, y: e.clientY });
      el.setPointerCapture(e.pointerId);
    });

    el.addEventListener('pointermove', (e) => {
      const last = this.held.get(e.pointerId);
      if (last && this.mode !== 'seat') {
        const before = this.pinchAngle();
        last.x = e.clientX;
        last.y = e.clientY;
        const turn = this.pinchAngle() - before;
        if (this.held.size === 2 && this.controls.enabled) {
          this.controls.rotateLeft(Math.atan2(Math.sin(turn), Math.cos(turn)));
        }
      } else if (last && !this.tween) {
        const before = this.pinchDistance();
        const dx = e.clientX - last.x;
        const dy = e.clientY - last.y;
        last.x = e.clientX;
        last.y = e.clientY;
        if (this.held.size > 1) {
          if (before > 0) this.zoomSeat(this.camera.fov * (before / Math.max(1, this.pinchDistance())));
          return;
        }
        this.yaw += dx * 0.0045;
        this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.0045, -1.25, 1.25);
        return;
      }
      if (e.pointerType === 'mouse' && e.buttons === 0) this.hover(e.clientX, e.clientY);
    });

    const release = (e: PointerEvent) => {
      const down = this.pointerDown;
      this.pointerDown = null;
      this.held.delete(e.pointerId);
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      if (!down || down.id !== e.pointerId) return;
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 7) {
        this.click(e.clientX, e.clientY, e.pointerType === 'mouse');
      }
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', (e) => {
      this.pointerDown = null;
      this.held.delete(e.pointerId);
    });
    el.addEventListener('pointerleave', () => this.clearHover());

    el.addEventListener(
      'wheel',
      (e) => {
        if (this.mode !== 'seat') return;
        e.preventDefault();
        this.zoomSeat(this.camera.fov + Math.sign(e.deltaY) * 3);
      },
      { passive: false },
    );
  }

  private pinchDistance(): number {
    const [a, b] = [...this.held.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  private pinchAngle(): number {
    const [a, b] = [...this.held.values()];
    return a && b ? Math.atan2(b.y - a.y, b.x - a.x) : 0;
  }

  private zoomSeat(fov: number): void {
    if (this.tween) return;
    this.camera.fov = THREE.MathUtils.clamp(fov, SEAT_FOV_MIN, SEAT_FOV_MAX);
    this.camera.updateProjectionMatrix();
  }

  private ndc(x: number, y: number): THREE.Vector2 {
    const r = this.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  }

  /** The block at a point. A finger that lands on an aisle means the stand right beside it. */
  private pickBlock(x: number, y: number, precise = true): number {
    for (const reach of precise ? [0] : [0, 6, 12]) {
      for (let turn = 0; turn < (reach === 0 ? 1 : 8); turn++) {
        const angle = (turn * Math.PI) / 4;
        this.raycaster.setFromCamera(this.ndc(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach), this.camera);
        const hit = this.raycaster.intersectObjects(this.blockHits, false)[0];
        if (hit) return hit.object.userData.block as number;
      }
    }
    return -1;
  }

  /**
   * Closest seat to a point, in the open block or one drawn next to it as
   * chairs. A finger is given the benefit of the doubt.
   */
  private pickSeat(x: number, y: number, precise = true): number {
    const r = this.renderer.domElement.getBoundingClientRect();
    const { pos } = this.layout;
    const v = new THREE.Vector3();
    let best = -1;
    let bestD = precise ? 18 : 26;
    for (const block of this.detail.blocks) {
      for (let i = block.seatStart; i < block.seatStart + block.seatCount; i++) {
        v.set(pos[i * 3], pos[i * 3 + 1] + 0.3, pos[i * 3 + 2]).project(this.camera);
        if (v.z < -1 || v.z > 1) continue;
        const px = r.left + ((v.x + 1) / 2) * r.width;
        const py = r.top + ((1 - v.y) / 2) * r.height;
        const d = Math.hypot(px - x, py - y) + (precise || this.status[i] === SEAT_FREE ? 0 : 9);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
    }
    return best;
  }

  /** Where a seat is on the page, or null when it is outside the picture. */
  locate(seat: number): { x: number; y: number } | null {
    const { pos } = this.layout;
    const v = new THREE.Vector3(pos[seat * 3], pos[seat * 3 + 1] + 0.3, pos[seat * 3 + 2]).project(this.camera);
    if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1 || Math.abs(v.z) > 1) return null;
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  private setHoverBlock(index: number): void {
    if (index === this.hoverBlock) return;
    if (this.hoverBlock >= 0) this.blockHits[this.hoverBlock].visible = false;
    this.hoverBlock = index;
    if (index >= 0) this.blockHits[index].visible = true;
  }

  private setHoverSeat(index: number): void {
    this.hoverSeat = index;
    this.drawCursor();
  }

  /** Lights up the seat under the mouse, unless it is marked as selected already. */
  private drawCursor(): void {
    const seat = this.hoverSeat;
    const show = seat >= 0 && !this.selection.includes(seat);
    if (show) this.placeInSeat(this.cursor, 0, seat);
    this.cursor.count = show ? 1 : 0;
    this.cursor.instanceMatrix.needsUpdate = true;
  }

  private clearHover(): void {
    this.setHoverBlock(-1);
    this.setHoverSeat(-1);
    this.renderer.domElement.style.cursor = '';
    this.events.onBlockHover(null, 0, 0);
    this.events.onSeatHover(null, 0, 0);
  }

  private hover(x: number, y: number): void {
    if (this.tween || this.touring) return;
    if (this.mode === 'stadium') {
      const block = this.pickBlock(x, y);
      this.setHoverBlock(block);
      this.renderer.domElement.style.cursor = block >= 0 ? 'pointer' : '';
      this.events.onBlockHover(block >= 0 ? block : null, x, y);
    } else if (this.mode === 'block') {
      const seat = this.pickSeat(x, y);
      if (seat !== this.hoverSeat) this.setHoverSeat(seat);
      this.renderer.domElement.style.cursor = seat >= 0 ? 'pointer' : '';
      this.events.onSeatHover(seat >= 0 ? seat : null, x, y);
    }
  }

  private click(x: number, y: number, precise: boolean): void {
    if (this.tween) return;
    if (this.mode === 'stadium') {
      const block = this.pickBlock(x, y, precise);
      if (block >= 0) this.events.onBlockPick(block);
    } else if (this.mode === 'block') {
      const seat = this.pickSeat(x, y, precise);
      if (seat >= 0) {
        // Seats too small for a finger come closer first; the next tap picks one.
        if (!precise && !this.fingerSized()) this.events.onSeatApproach(seat);
        else this.events.onSeatPick(seat);
        return;
      }
      const block = this.pickBlock(x, y);
      if (block >= 0 && block !== this.activeBlock) this.events.onBlockPick(block);
    }
  }

  // ------------------------------------------------------------------- render

  private resize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h;
    this.reframe = true;
    this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();

    const before = this.home;
    this.home = homeView(this.venue.shape, this.extent, this.camera.aspect);
    this.around = distancesAround(this.extent, this.camera.aspect, this.home);
    this.applyControlLimits();
    // Rotating the device keeps the visitor's zoom relative to the new framing.
    if (before.distance > 0 && this.mode === 'stadium' && !this.tween) {
      const { target } = this.controls;
      this.camera.position.sub(target).multiplyScalar(this.home.distance / before.distance);
      target.add(this.home.look).sub(before.look);
      this.camera.position.add(target);
    }
  }

  /** Eases towards the current framing and the crowd's presence. */
  private updateAmbience(dt: number): void {
    const k = this.reducedMotion ? 1 : 1 - Math.exp(-dt * 5);
    this.presence += (palette.crowd.presence[this.mode] - this.presence) * k;
    this.crowdMaterial.color.setScalar(this.presence);
    this.crowdMaterial.emissive.copy(HAZE).multiplyScalar(1 - this.presence);

    // In a block the picture only moves when the visitor or a flight moves it:
    // a panel that changes size must not slide seats away from under a finger.
    if (this.mode !== 'block' || this.tween?.reframe || this.reframe) {
      const lift = this.mode === 'stadium' ? this.home.lift * this.container.clientHeight : 0;
      this.framing = (this.insets.bottom - this.insets.top) / 2 + lift;
      this.reframe = false;
    }
    this.viewShift += (this.framing - this.viewShift) * k;
    this.camera.near = nearPlane(this.camera.position.length(), this.scale);
    this.camera.updateProjectionMatrix();

    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    if (Math.abs(this.viewShift) > 0.5) this.camera.setViewOffset(w, h, 0, this.viewShift, w, h);
    else if (this.camera.view?.enabled) this.camera.clearViewOffset();
  }

  private render(): void {
    this.timer.update();
    const dt = Math.min(0.05, this.timer.getDelta());
    this.frame++;
    this.updateAmbience(dt);

    if (this.tween) {
      const tw = this.tween;
      tw.t = Math.min(1, tw.t + dt / tw.duration);
      const e = ease(tw.t);
      this.camera.position.lerpVectors(tw.fromPos, tw.toPos, e);
      this.look.lerpVectors(tw.fromLook, tw.toLook, e);
      this.camera.lookAt(this.look);
      this.camera.fov = THREE.MathUtils.lerp(tw.fromFov, tw.toFov, e);
      this.camera.updateProjectionMatrix();
      if (tw.t >= 1) {
        this.tween = null;
        tw.done();
      }
    } else if (this.touring) {
      this.tourAngle += (dt * Math.PI * 2) / 18;
      this.camera.position.copy(tourPosition(this.tourStart, this.tourAngle, this.scale));
      this.camera.lookAt(this.tourLook);
      if (this.tourAngle >= Math.PI * 2) this.flyToStadium();
    } else if (this.mode === 'seat') {
      this.camera.lookAt(this.camera.position.clone().add(this.lookDir()));
    } else {
      this.updateReach();
      this.turnControls();
    }

    if (!this.reducedMotion) {
      this.match.update(dt);
      this.led.offset.x = (this.led.offset.x + dt * 0.02) % 1;
    }
    if (this.frame % 30 === 0) this.scoreboard.update(this.match.elapsed * 20);

    this.renderer.render(this.scene, this.camera);
  }

  /** Gives everything back to the browser: it allows only a few WebGL contexts at a time. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.scene.traverse((object) => {
      const { geometry, material } = object as Partial<THREE.Mesh>;
      geometry?.dispose();
      for (const m of material ? [material].flat() : []) {
        for (const value of Object.values(m)) if (value instanceof THREE.Texture) value.dispose();
        m.dispose();
      }
      if (object instanceof THREE.InstancedMesh) object.dispose();
    });
    this.scene.clear();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
