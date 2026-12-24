import { onLight } from '../colour';
import { HoldRefused, type SeatEvent, type SeatSession } from '../data/seatSession';
import {
  bestRun,
  runInNextRow,
  SEAT_FREE,
  SEAT_MINE,
  SEAT_SOLD,
  type Block,
  type Layout,
} from '../domain/layout';
import { rebuildLayout, type StoredLayout } from '../domain/layoutExport';
import { toggleSeat } from '../domain/selection';
import { isBowl } from '../domain/shape';
import { mapOf } from '../domain/stadiumMap';
import { viewScore } from '../domain/viewScore';
import { createI18n, type I18n, type Lang, type Localized } from '../i18n';
import { palette } from '../scene/palette';
import type { StadiumScene, ViewMode } from '../scene/StadiumScene';
import { runBeside, type Side } from './beside';
import { Steps, type Step } from './steps';
import { buildRoot, ICONS, type PartName } from './template';

export interface SeatCategory {
  id: number;
  name: Localized;
  color: string;
  priceMinor: number;
  feeMinor: number;
  /** What one seat costs, service fee included: the only price that is shown on its own. */
  totalMinor: number;
}

export interface SeatPickerTeam {
  name: Localized;
  short: string;
  colors: readonly [string, string];
}

/** Why the stadium cannot be shown; seats then have to be chosen another way. */
export type SeatPickerFailure = 'webgl' | 'download' | 'layout' | 'data';

export interface SeatPickerOptions {
  lang: Lang;
  /** Availability and the basket. The caller creates it and closes it. */
  session: SeatSession;
  stadium: { name: Localized; layout: StoredLayout };
  match: {
    /** Competition and round. */
    label: Localized;
    kickoffAt: string;
    /** IANA zone of the stadium; every time is shown in it. */
    timeZone: string;
    home: SeatPickerTeam;
    away: SeatPickerTeam;
  };
  categories: readonly SeatCategory[];
  currency: string;
  /** Most seats in one basket. */
  maxSeats: number;
  /** The visitor is done choosing: the seats in the basket are held for them. */
  onCheckout(): void;
  /** Leaves the picker. Without it there is no exit button. */
  onExit?(): void;
  /** Extra buttons next to the ones that turn the stadium. */
  tools?: readonly { id: string; label: Localized; run(): void }[];
  /** Adds up seats that are not held yet. Without it their prices are listed, not summed. */
  sum?(seats: readonly number[]): { feeMinor: number; totalMinor: number };
  onFailure?(reason: SeatPickerFailure, error: unknown): void;
}

export interface SeatPicker {
  /** True once the stadium can be used, false if it never will be. */
  readonly ready: Promise<boolean>;
  /** Empty place beside the visitor's seats, in view while there are any, for the caller to fill (a countdown). */
  readonly slot: HTMLElement;
  /** Empty place for the caller's own words on the match. Left empty, the picker names the teams itself. */
  readonly about: HTMLElement;
  readonly root: HTMLElement;
  setLang(lang: Lang): void;
  /** Shows the view from one seat. */
  visit(seat: number): void;
  /** Block, row and seat number, in the picker's language. */
  describe(seat: number): string;
  notify(message: string): void;
  /** Where a seat is on screen right now, or null when it is out of sight. */
  locate(seat: number): { x: number; y: number } | null;
  /** Takes everything down: the page, WebGL, listeners and timers. */
  destroy(): void;
}

/**
 * Phones, upright or on their side: the stadium fills the screen with one bar over it, and
 * everything else is a press away. Larger screens have the panels in a column beside it.
 */
const isPhone = (width: number, height: number) => width <= 720 || height <= 460;

/** Set once the first line of help has been seen. */
const TIP_KEY = 'maq3ad.seats.tip';

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

/** A coloured dot. Its colour is applied by `paint`: a strict page forbids style attributes. */
const dot = (color: string) => `<i class="sm-dot" data-color="${esc(color)}"></i>`;

function webglAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    // Browsers allow only a few contexts at a time: this one is not needed any more.
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(gl);
  } catch {
    return false;
  }
}

/** Puts the seat picker in an element with a size of its own, filling it. */
export function mountSeatPicker(container: HTMLElement, options: SeatPickerOptions): SeatPicker {
  const { session, match, stadium, maxSeats } = options;
  // Requested right away so the panels can appear while the 3D code downloads.
  const sceneModule = import('../scene/StadiumScene');
  sceneModule.catch(() => undefined);

  let i18n: I18n = createI18n(options.lang, options.currency, match.timeZone);
  const t: I18n['t'] = (key, params) => i18n.t(key, params);
  const { root, part } = buildRoot(i18n);
  container.append(root);

  const offered = options.categories.map((c) => ({ ...c, color: onLight(c.color) }));
  const categories = new Map(offered.map((c) => [c.id, c]));
  const state = {
    mode: 'stadium' as ViewMode,
    block: -1,
    /** Seat the camera is in, or the one selected in the block view. */
    seat: -1,
    /** Neighbouring seats offered or selected together; always includes `seat`. */
    group: [] as number[],
    /** How many seats the visitor wants next to each other. */
    party: 1,
    /** Categories the visitor asked to see lit up; none means all of them. */
    lit: new Set<number>(),
    /** The visitor has come close to the seats of the open block. */
    near: false,
    /** Seats are large enough for a finger right now, however they came to be. */
    close: false,
    phone: true,
    autoRotate: false,
  };

  let layout: Layout;
  let scene: StadiumScene | null = null;
  let steps: Steps;
  let destroyed = false;
  const cleanup: (() => void)[] = [];
  const page = window.location.pathname;

  // --------------------------------------------------------------- helpers

  const basket = () => session.view.basket;
  const statusOf = (seat: number) => session.view.status[seat];
  const blockOf = (seat: number): Block => layout.blocks[layout.seatBlock[seat]];
  /** What a block is sold as in this match; nothing for a block that is closed or has no price. */
  const categoryOf = (block: Block): SeatCategory | undefined => categories.get(block.category);
  /** Of a seat that is on sale. */
  const saleOf = (seat: number): SeatCategory => {
    const category = categoryOf(blockOf(seat));
    if (!category) throw new Error(`Seat ${seat} is not on sale`);
    return category;
  };
  const priceOf = (seat: number) => saleOf(seat).totalMinor;
  /**
   * Whether a block is sold to visiting supporters. The first stadium only dresses the crowd
   * there: its document says nothing about who may buy.
   */
  const isAwaySection = (block: Block) => block.away && !isBowl(stadium.layout.shape);
  const scoreOf = (seat: number) =>
    viewScore(layout.pos[seat * 3], layout.pos[seat * 3 + 1], layout.pos[seat * 3 + 2]);
  const freeCount = (block: Block) => {
    if (!categoryOf(block)) return 0;
    let n = 0;
    for (let i = block.seatStart; i < block.seatStart + block.seatCount; i++) if (statusOf(i) === SEAT_FREE) n++;
    return n;
  };
  const blockName = (block: Block) => `${t('block')} ${i18n.label(block.label)}`;
  const placeOf = (seat: number) =>
    `${t('row')} ${i18n.number(layout.seatRow[seat])} · ${t('seat')} ${i18n.number(layout.seatNum[seat])}`;
  const seatName = (seat: number) => `${blockName(blockOf(seat))} · ${placeOf(seat)}`;
  /** Neighbours in one row. Groups are kept in seating order. */
  const isRun = (group: number[]) =>
    group.every(
      (s, k) =>
        k === 0 ||
        (s === group[k - 1] + 1 &&
          layout.seatRow[s] === layout.seatRow[group[0]] &&
          layout.seatBlock[s] === layout.seatBlock[group[0]]),
    );
  /** In more than one block, so that a row and a number no longer say which seat. */
  const isSpread = (group: number[]) => group.some((s) => layout.seatBlock[s] !== layout.seatBlock[group[0]]);
  const groupPlace = (group: number[]) => {
    if (group.length === 1) return placeOf(group[0]);
    if (!isRun(group)) return i18n.count('seats', group.length);
    const [first, last] = [group[0], group[group.length - 1]];
    return `${t('row')} ${i18n.number(layout.seatRow[first])} · ${t('seats')} ${i18n.number(layout.seatNum[first])}–${i18n.number(layout.seatNum[last])}`;
  };
  /** Can still be offered: not sold, and not already in the visitor's basket. */
  const isFree = (seat: number) =>
    statusOf(seat) === SEAT_FREE && Boolean(categoryOf(blockOf(seat))) && !basket().includes(seat);
  const middleOf = (group: number[]) => group[group.length >> 1];
  /** Seats selected so far that can still come along to another block. */
  const pending = () => (state.mode === 'stadium' ? [] : state.group.filter(isFree));
  /** The seat a selection is seen from first: the one just touched, else the one before it. */
  const lastPicked = (group: number[], seat: number) =>
    group.includes(seat) ? seat : group.includes(state.seat) ? state.seat : (group[group.length - 1] ?? -1);
  /**
   * What a group of seats costs. Only the server adds prices up, so until the
   * seats are held several of them read "2 × 100" rather than a sum.
   */
  function priceLabel(group: number[]): { total: string; note: string } {
    const sum = options.sum?.(group);
    if (sum) return { total: i18n.price(sum.totalMinor), note: t('feeIncluded', { fee: i18n.price(sum.feeMinor) }) };
    if (group.length === 1) {
      const { totalMinor, feeMinor } = saleOf(group[0]);
      return { total: i18n.price(totalMinor), note: t('feeIncluded', { fee: i18n.price(feeMinor) }) };
    }
    const counts = new Map<number, number>();
    for (const seat of group) counts.set(priceOf(seat), (counts.get(priceOf(seat)) ?? 0) + 1);
    const total = [...counts].map(([price, n]) => `<bdi>${i18n.number(n)} × ${i18n.price(price)}</bdi>`).join(' + ');
    return { total, note: t('feeIncludedEach') };
  }
  /** Categories in the running for the best view. */
  const wanted = (category: number) => (state.lit.size > 0 ? state.lit.has(category) : categories.has(category));
  const inBasket = (group: readonly number[]) => group.length > 0 && group.every((s) => basket().includes(s));
  const bestLabel = () =>
    state.party === 1 ? t('bestSeat') : state.party === 2 ? t('bestPair') : t('bestGroup', { n: i18n.number(state.party) });
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function paint(el: ParentNode): void {
    for (const mark of el.querySelectorAll<HTMLElement>('[data-color]')) mark.style.background = mark.dataset.color ?? '';
    for (const bar of el.querySelectorAll<HTMLElement>('[data-fill]')) bar.style.inlineSize = `${bar.dataset.fill}%`;
  }

  /** Replaces a panel's content without dropping keyboard focus from it. */
  function swap(el: HTMLElement, html: string): void {
    const active = document.activeElement;
    const focused = active instanceof HTMLElement && el.contains(active) ? active.dataset : null;
    el.innerHTML = html;
    paint(el);
    if (!focused?.action) return;
    const step = focused.step ? `[data-step="${focused.step}"]` : '';
    const id = focused.id ? `[data-id="${focused.id}"]` : '';
    const find = (seat: string) => el.querySelector<HTMLElement>(`[data-action="${focused.action}"]${step}${id}${seat}`);
    (find(focused.seat ? `[data-seat="${focused.seat}"]` : '') ?? find(''))?.focus();
  }

  let toastTimer = 0;
  cleanup.push(() => window.clearTimeout(toastTimer));
  function toast(message: string): void {
    const el = part('toast');
    el.textContent = message;
    el.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => (el.hidden = true), 4200);
  }

  function showTooltip(html: string | null, x: number, y: number): void {
    const el = part('tooltip');
    if (html === null) {
      el.hidden = true;
      return;
    }
    el.innerHTML = html;
    paint(el);
    el.hidden = false;
    const box = root.getBoundingClientRect();
    const [w, h] = [el.offsetWidth, el.offsetHeight];
    el.style.left = `${Math.max(8, Math.min(box.width - w - 8, x - box.left + 14))}px`;
    el.style.top = `${Math.max(8, Math.min(box.height - h - 8, y - box.top + 16))}px`;
  }

  /** The category as a visitor reads it, and whose section it is. */
  const categoryName = (block: Block, category: SeatCategory) =>
    `${esc(category.name[i18n.lang])}${isAwaySection(block) ? ` · ${t('awaySection')}` : ''}`;

  function blockTooltip(block: Block): string {
    const c = categoryOf(block);
    if (!c) return `<b>${blockName(block)}</b><span>${t('notForSale')}</span>`;
    return (
      `<b>${blockName(block)}</b>` +
      `<span>${dot(c.color)}${categoryName(block, c)} · ${i18n.price(c.totalMinor)}</span>` +
      `<span>${i18n.count('free', freeCount(block))}</span>`
    );
  }

  function seatStateLabel(seat: number): string {
    if (statusOf(seat) === SEAT_MINE) return t('yours');
    if (!categoryOf(blockOf(seat))) return t('notForSale');
    if (statusOf(seat) === SEAT_SOLD) return t('sold');
    return basket().includes(seat) ? t('inBasket') : t('available');
  }

  function seatTooltip(seat: number): string {
    const free = statusOf(seat) === SEAT_FREE && Boolean(categoryOf(blockOf(seat)));
    return (
      `<b>${layout.seatBlock[seat] === state.block ? placeOf(seat) : seatName(seat)}</b>` +
      `<span>${seatStateLabel(seat)}${free ? ` · ${i18n.price(priceOf(seat))}` : ''}</span>` +
      (free ? `<span>${t('viewScore')}: ${i18n.number(scoreOf(seat))}/${i18n.number(100)}</span>` : '')
    );
  }

  // ------------------------------------------------------------ navigation

  const hintFor = (mode: ViewMode) =>
    mode === 'block'
      ? !categoryOf(layout.blocks[state.block])
        ? t('seatNotForSale')
        : t(state.group.length > 0 ? 'hintSelected' : touch ? 'hintBlockTouch' : 'hintBlock')
      : mode === 'stadium'
        ? t(touch ? 'hintStadiumTouch' : 'hintStadium')
        : t(touch ? 'hintSeatTouch' : 'hintSeat');

  function setMode(mode: ViewMode, block: number, group: number[], seat = -1): void {
    state.mode = mode;
    state.block = block;
    state.group = group;
    state.seat = seat;
    root.dataset.mode = mode;
    renderStep();
    part('hint').textContent = hintFor(mode);
    syncInsets();
    steps.track({ mode, block, group, seat, near: mode === 'block' && (state.near || group.length > 0) });
  }

  /** Everything that says where the visitor is and what comes next. */
  function renderStep(): void {
    renderCrumbs();
    renderCard();
    renderKeep();
    renderRound();
    renderMinimapState();
  }

  function enterStadium(): void {
    state.near = state.close = false;
    scene?.flyToStadium();
    setMode('stadium', -1, []);
  }

  /** Opens a block: all of it, or close to one seat. Seats selected so far can come along. */
  function enterBlock(block: number, group: number[] = [], focus = -1): void {
    state.near = state.close = focus >= 0;
    scene?.flyToBlock(block, group, focus);
    setMode('block', block, group, lastPicked(group, focus));
  }

  /** Comes close to the seats of the open block, where the best of them is. */
  function approach(block: number, group: number[] = []): void {
    const { seatStart, count } = layout.blocks[block].rows[layout.blocks[block].rows.length >> 1];
    const best = categoryOf(layout.blocks[block]) ? bestRun(layout, isFree, [layout.blocks[block]], 1, scoreOf) : [];
    enterBlock(block, group, best[0] ?? seatStart + (count >> 1));
  }

  /** Sits in one seat of a group; from the middle unless told otherwise. */
  function enterSeats(group: number[], from = -1): void {
    const seat = group.includes(from) ? from : middleOf(group);
    scene?.flyToSeat(seat);
    setMode('seat', layout.seatBlock[seat], group, seat);
  }

  /** Same as enterSeats, but explains itself when there are no `count` such seats. */
  function offer(group: number[], count = state.party): void {
    if (group.length > 0) enterSeats(group);
    else toast(t('noGroup', { n: i18n.number(count) }));
  }

  /** Seats to move over to from here: the nearest free ones in the same row. */
  const beside = (side: Side) => (isRun(state.group) ? runBeside(layout, isFree, state.group, side) : []);

  /**
   * Adds one seat to the selection, or takes it out again. Confirming comes
   * next. A seat already in the basket or booked can only be looked at alone.
   */
  function pickSeat(seat: number): void {
    if (statusOf(seat) !== SEAT_MINE && !categoryOf(blockOf(seat))) {
      toast(t('seatNotForSale'));
      return;
    }
    if (statusOf(seat) === SEAT_SOLD) {
      toast(t('seatSold'));
      return;
    }
    const group = toggleSeat(state.group, seat, isFree, session.view.room);
    if (group === 'apart') {
      toast(t(statusOf(seat) === SEAT_MINE ? 'seatYours' : 'seatInBasket'));
      return;
    }
    if (group === 'full') {
      toast(fullText());
      return;
    }
    part('toast').hidden = true;
    // A seat added across the aisle opens its own block, and the rest stay selected.
    const block = group.includes(seat) ? layout.seatBlock[seat] : state.block;
    if (block === state.block) scene?.select(group);
    else scene?.holdBlock(block, group);
    setMode('block', block, group, lastPicked(group, seat));
  }

  function clearSelection(): void {
    scene?.select([]);
    setMode('block', state.block, []);
  }

  /** Back to the seat among its neighbours, still selected unless it was taken. */
  function leaveSeat(): void {
    enterBlock(state.block, pending(), state.seat);
  }

  /** Returns to a step the visitor has been at before. */
  function restore(step: Step): void {
    closeSheets();
    if (step.mode === 'seat') enterSeats(step.group, step.seat);
    else if (step.mode === 'stadium') enterStadium();
    else {
      const group = step.group.filter(isFree);
      if (step.near && step.seat >= 0) enterBlock(step.block, group, step.seat);
      else if (step.near) approach(step.block, group);
      else enterBlock(step.block, group);
    }
  }

  /** Tells the camera how much of a phone screen the panels are covering. */
  function syncInsets(): void {
    if (!scene) return;
    const box = root.getBoundingClientRect();
    const dock = part('dock').getBoundingClientRect();
    // A bar that leaves half of the width free hides nothing in the middle.
    if (!state.phone || dock.width < box.width / 2) {
      scene.setInsets(0, 0);
      return;
    }
    const top = state.mode === 'seat' ? 0 : part('chips').getBoundingClientRect().bottom - box.top;
    scene.setInsets(Math.max(0, top), Math.max(0, box.bottom - dock.top));
  }

  function back(): void {
    if (state.mode === 'seat') leaveSeat();
    else if (state.mode === 'block' && (state.near || state.group.length > 0)) enterBlock(state.block);
    else if (state.mode === 'block') enterStadium();
  }

  // ---------------------------------------------------------------- layout

  /** Puts every panel where the size of the picker has room for it. */
  function arrange(): void {
    const { width, height } = root.getBoundingClientRect();
    const phone = isPhone(width, height);
    const known = root.dataset.layout;
    if (known === (phone ? 'phone' : 'wide')) return;
    closeSheets();
    state.phone = phone;
    root.dataset.layout = phone ? 'phone' : 'wide';
    const put = (place: PartName, ...names: PartName[]) => part(place).append(...names.map((name) => part(name)));
    if (phone) {
      put('chips', 'legend');
      put('moreBody', 'matchPanel', 'finder', 'legendHint', 'minimapPanel', 'tools', 'key');
      put('basketBody', 'drawer');
      part('rail').prepend(part('tip'));
      part('keepSeats').before(part('slot'));
    } else {
      part('side').prepend(part('matchPanel'));
      put('legendPanel', 'legendTitle', 'legend', 'finder', 'legendHint');
      part('crumbsNav').after(part('tip'));
      put('corner', 'tools', 'minimapPanel');
      put('dock', 'card', 'key');
      put('basketPanel', 'slot', 'drawer');
    }
    if (known) renderAll();
  }

  const sheets = ['moreSheet', 'basketSheet'] as const;
  function closeSheets(): void {
    for (const name of sheets) if (part<HTMLDialogElement>(name).open) part<HTMLDialogElement>(name).close();
  }

  function openSheet(name: (typeof sheets)[number]): void {
    if (state.phone) part<HTMLDialogElement>(name).showModal();
    if (name === 'basketSheet') part('basketBtn').setAttribute('aria-expanded', String(state.phone));
  }

  for (const name of sheets) {
    const sheet = part<HTMLDialogElement>(name);
    let outside = false;
    sheet.addEventListener('pointerdown', (e) => (outside = e.target === sheet));
    // Only a press that starts and ends beside the sheet closes it.
    sheet.addEventListener('click', (e) => {
      if (outside && e.target === sheet) sheet.close();
    });
    sheet.addEventListener('close', () => part('basketBtn').setAttribute('aria-expanded', 'false'));
  }

  // ------------------------------------------------------------------- tip

  function tipSeen(): boolean {
    try {
      return window.localStorage.getItem(TIP_KEY) !== null;
    } catch {
      return false;
    }
  }

  /** How to move the picture, said once: the first touch shows that it is known. */
  function showTip(): void {
    if (tipSeen()) return;
    part('tip').hidden = false;
    const done = () => {
      part('tip').hidden = true;
      root.removeEventListener('pointerdown', done);
      try {
        window.localStorage.setItem(TIP_KEY, '1');
      } catch {
        // It is said again next time.
      }
    };
    root.addEventListener('pointerdown', done);
  }

  // ---------------------------------------------------------------- basket

  /** Seats booked before that count towards the limit now. */
  const bookedBefore = () => Math.max(0, maxSeats - session.view.room - basket().length);

  function fullText(): string {
    const booked = bookedBefore();
    return booked > 0
      ? t('basketFullBooked', { n: i18n.number(maxSeats), booked: i18n.number(booked) })
      : t(session.perCustomer ? 'matchFull' : 'basketFull', { n: i18n.number(maxSeats) });
  }

  /** Adds the seats that are missing, or removes them all if none is. Tells whether that is what happened. */
  async function toggleBasket(seats: number[]): Promise<boolean> {
    if (session.view.busy) return false;
    const kept = basket();
    const missing = seats.filter((s) => !kept.includes(s));
    if (missing.some((s) => statusOf(s) !== SEAT_FREE)) return false;
    if (missing.length > session.view.room) {
      toast(fullText());
      return false;
    }
    try {
      await session.setHold(missing.length > 0 ? [...kept, ...missing] : kept.filter((s) => !seats.includes(s)));
      return !destroyed;
    } catch (error) {
      // Seats somebody else was faster to are explained where they are taken out.
      const explained = error instanceof HoldRefused && error.seats.length > 0;
      if (!destroyed && !explained) {
        toast(error instanceof HoldRefused && error.message ? error.message : t('holdFailed'));
      }
      return false;
    }
  }

  /** Seats taken by somebody else while the visitor was choosing them leave the selection. */
  function dropTaken(changed: readonly number[]): void {
    const gone = state.group.filter((s) => changed.includes(s) && statusOf(s) === SEAT_SOLD);
    if (gone.length === 0) {
      renderCard();
      renderRound();
      return;
    }
    const group = state.group.filter((s) => !gone.includes(s));
    if (state.mode === 'block') {
      scene?.select(group);
      setMode('block', state.block, group, lastPicked(group, -1));
    } else if (group.length === 0) renderCard();
    else if (group.includes(state.seat)) setMode('seat', state.block, group, state.seat);
    else enterSeats(group);
    toast(
      gone.length === 1
        ? t('seatGone', { seat: seatName(gone[0]) })
        : t('seatsGone', { n: i18n.number(gone.length), seats: gone.map(seatName).join(t('comma')) }),
    );
  }

  function onSession(event: SeatEvent): void {
    if (event.type === 'seats') {
      scene?.refresh(event.changed);
      dropTaken(event.changed);
      return;
    }
    scene?.setBasket(new Set(basket()));
    renderCard();
    renderKeep();
    renderRound();
    renderDrawer();
    syncInsets();
    if (event.type === 'expired') toast(t('holdExpired'));
  }

  // --------------------------------------------------------------- render

  function renderStatic(): void {
    const { home, away, label, kickoffAt } = match;
    const { lang } = i18n;
    root.lang = lang;
    root.dir = i18n.dir;
    part('scene').setAttribute('aria-label', t('sceneLabel'));
    part('homeName').textContent = home.name[lang];
    part('awayName').textContent = away.name[lang];
    part('homeDot').style.background = home.colors[0];
    part('awayDot').style.background = away.colors[0];
    part('vs').textContent = t('vs');
    part('meta').textContent = `${label[lang]} · ${stadium.name[lang]} · ${i18n.dateTime(kickoffAt)}`;
    part('exit').setAttribute('aria-label', t('exit'));
    part('legendTitle').textContent = t('legendTitle');
    part('legendHint').textContent = t('finderHint');
    part('minimapTitle').textContent = t('minimapTitle');
    part('crumbsNav').setAttribute('aria-label', t('stadium'));
    part('chips').setAttribute('aria-label', t('legendTitle'));
    part('backLabel').textContent = t('back');
    part('moreTitle').textContent = t('moreTitle');
    part('basketTitle').textContent = t('basket');
    part('keepGo').textContent = t('checkout');
    part('tip').textContent = t(touch ? 'tipTouch' : 'hintStadium');
    for (const [name, text] of [
      ['viewBtn', 'viewBlock'],
      ['moreBtn', 'more'],
      ['besideLeft', 'besideLeft'],
      ['besideRight', 'besideRight'],
    ] as const) {
      part(name).setAttribute('aria-label', t(text));
      part(name).title = t(text);
    }
    for (const button of root.querySelectorAll('[data-action="close-sheet"]')) button.setAttribute('aria-label', t('close'));
    const key = (color: string, text: string) => `<li>${dot(color)}${text}</li>`;
    swap(
      part('key'),
      key(palette.chair.sold, t('sold')) + key(palette.chair.chosen, t('selected')) + key(palette.chair.mine, t('yours')),
    );
    part('key').setAttribute('aria-label', t('colours'));
    renderTools();
    renderLegend();
    renderFinder();
  }

  /** Neighbours read as one place, anything else as a number of seats. */
  const seatsAt = (seats: readonly number[]): string => {
    const group = [...seats].sort((a, b) => a - b);
    if (isSpread(group)) return group.map(seatName).join(t('comma'));
    return `${blockName(blockOf(group[0]))} · ${isRun(group) ? groupPlace(group) : group.map(placeOf).join(t('comma'))}`;
  };

  /** The visitor's seats so far, under whatever the step is about. */
  function renderKeep(): void {
    const { hold } = session.view;
    const kept = basket();
    const count = part('basketCount');
    const n = i18n.number(kept.length);
    if (count.textContent !== n) {
      count.textContent = n;
      if (kept.length > 0 && !still) {
        count.animate([{ scale: 1.35 }, { scale: 1 }], { duration: 240, easing: 'cubic-bezier(0.22, 0.8, 0.3, 1)' });
      }
    }
    part('basketLabel').textContent = i18n.count('seats', kept.length).replace(/^\d+\s/, '');
    part('basketBtn').setAttribute('aria-label', t('basketOpen', { seats: i18n.count('seats', kept.length) }));
    part('keepTotal').innerHTML = hold && kept.length > 0 ? i18n.price(hold.pricing.totalMinor) : '';
    part('keepSeats').textContent = kept.length > 0 ? seatsAt(kept) : '';
    // One thing to do next at a time: seats that are not kept yet come first.
    part('keep').hidden = !state.phone || kept.length === 0 || state.group.some(isFree);
    if (state.phone) part('dock').hidden = part('card').hidden && part('keep').hidden;
    else part('dock').hidden = part('card').hidden;
  }

  /** The round buttons over the picture, each only where it leads somewhere. */
  function renderRound(): void {
    const block = layout.blocks[state.block];
    part('moreBtn').hidden = !state.phone || state.mode === 'seat';
    part('viewBtn').hidden =
      !state.phone || state.mode !== 'block' || state.group.length > 0 || !categoryOf(block) || freeCount(block) === 0;
    for (const [name, side] of [
      ['besideLeft', 'left'],
      ['besideRight', 'right'],
    ] as const) {
      part(name).hidden = state.mode !== 'seat' || beside(side).length === 0;
    }
  }

  /** Party size stepper, shared by the overview and the block card. */
  function partyControl(): string {
    const step = (by: number, label: string, sign: string, off: boolean) =>
      `<button type="button" data-action="party" data-step="${by}" aria-label="${label}" ${off ? 'disabled' : ''}>${sign}</button>`;
    return (
      `<div class="sm-party" role="group" aria-label="${t('party')}"><span>${t('party')}</span><div class="sm-stepper">` +
      step(-1, t('partyLess'), '−', state.party <= 1) +
      `<output aria-live="polite">${i18n.number(state.party)}</output>` +
      step(1, t('partyMore'), '+', state.party >= maxSeats) +
      `</div></div>`
    );
  }

  function renderFinder(): void {
    swap(
      part('finder'),
      partyControl() + `<button type="button" class="sm-btn sm-primary" data-action="best-overall">${bestLabel()}</button>`,
    );
  }

  function renderTools(): void {
    const tool = (action: string, sign: string, label: string, more = '') =>
      `<button class="sm-btn sm-ghost" type="button" data-action="${action}"${more}>${sign}${esc(label)}</button>`;
    const extra = (options.tools ?? []).map(({ id, label }) => tool('tool', '', label[i18n.lang], ` data-id="${id}"`)).join('');
    swap(
      part('tools'),
      tool('rotate', ICONS.turn, t('autoRotate'), ` aria-pressed="${state.autoRotate}"`) +
        tool('tour', ICONS.lap, t('tour')) +
        extra +
        (state.phone && options.onExit ? tool('exit', '', t('exit')) : ''),
    );
  }

  function renderLegend(): void {
    const chips = offered
      .map(
        (c) =>
          `<li><button type="button" class="sm-chip" data-action="filter" data-id="${c.id}" aria-pressed="${state.lit.has(c.id)}">` +
          `${dot(c.color)}<span>${esc(c.name[i18n.lang])}</span><b>${i18n.price(c.totalMinor)}</b></button></li>`,
      )
      .join('');
    swap(part('legend'), chips);
  }

  function renderCrumbs(): void {
    part('exit').hidden = !options.onExit || state.mode !== 'stadium';
    part('backBtn').hidden = state.mode === 'stadium';
    const items: string[] = [];
    const link = (action: string, label: string, current: boolean) =>
      current
        ? `<li aria-current="page">${label}</li>`
        : `<li><button type="button" class="sm-crumb" data-action="${action}">${label}</button></li>`;
    items.push(link('go-stadium', esc(stadium.name[i18n.lang]), state.mode === 'stadium'));
    if (state.block >= 0) {
      items.push(link('go-block', blockName(layout.blocks[state.block]), state.mode === 'block'));
    }
    if (state.mode === 'seat') {
      items.push(link('', groupPlace(state.group), true));
    }
    part('crumbs').innerHTML = items.join('');
  }

  let shownStep = '';
  function renderCard(): void {
    const el = part('card');
    const html =
      state.mode === 'stadium'
        ? stadiumCard()
        : state.mode === 'seat'
          ? seatCard()
          : state.group.length > 0
            ? selectionCard()
            : blockCard();
    el.hidden = html === '';
    swap(el, html);
    // The bar answers a step with its new words; news about seats does not make it move.
    const step = `${state.mode} ${state.block} ${state.group.length > 0} ${inBasket(state.group)}`;
    if (step !== shownStep && !still && html) {
      el.animate(
        [
          { opacity: 0, translate: '0 6px' },
          { opacity: 1, translate: '0 0' },
        ],
        { duration: 240, easing: 'cubic-bezier(0.22, 0.8, 0.3, 1)' },
      );
    }
    shownStep = step;
  }

  /** What a phone says over the whole stadium; larger screens have the panel for it. */
  function stadiumCard(): string {
    if (!state.phone || basket().length > 0) return '';
    return (
      `<div class="sm-ask"><p><b>${t('tapBlock')}</b><span>${t('tapBlockMore')}</span></p>` +
      `<button type="button" class="sm-btn sm-primary" data-action="best-overall">${bestLabel()}</button></div>`
    );
  }

  const head = (title: string, end: string) => `<div class="sm-card-head"><h2>${title}</h2>${end}</div>`;
  const priceTag = (html: string) => `<b class="sm-price">${html}</b>`;

  function blockCard(): string {
    const block = layout.blocks[state.block];
    const c = categoryOf(block);
    const tier = `${t('tier')} ${i18n.number(block.tier)}`;
    if (!c) return head(blockName(block), '') + `<p class="sm-sub">${tier} · ${t('notForSale')}</p>`;
    const free = freeCount(block);
    const left = i18n.count('free', free);
    if (state.phone) {
      // Among the seats, with some kept already, those are what the bar is about.
      if (state.close && basket().length > 0) return '';
      return (
        `<div class="sm-ask"><div>${head(blockName(block), priceTag(i18n.price(c.totalMinor)))}` +
        `<p class="sm-sub">${state.close && free > 0 ? t('tapSeat') : dot(c.color) + left}${isAwaySection(block) ? ` · ${t('awaySection')}` : ''}</p></div>` +
        (state.close
          ? ''
          : `<button type="button" class="sm-btn ${basket().length > 0 ? 'sm-ghost' : 'sm-primary'}" data-action="enter">${t('enterBlock')}</button>`) +
        `</div>`
      );
    }
    return (
      head(blockName(block), priceTag(i18n.price(c.totalMinor))) +
      `<p class="sm-sub">${dot(c.color)}${categoryName(block, c)} · ${left} · ${tier}</p>` +
      partyControl() +
      `<div class="sm-actions">` +
      `<button type="button" class="sm-btn sm-primary" data-action="best-seat" ${free === 0 ? 'disabled' : ''}>${bestLabel()}</button>` +
      `</div>`
    );
  }

  const scoreText = (low: number, high = low) =>
    `${t('viewScore')} ${i18n.number(low)}${low === high ? '' : `–${i18n.number(high)}`}/${i18n.number(100)}`;

  /** Adds the seats the step is about, or gives them back; nothing for seats that cannot be had. */
  function keepButton(add: string): string {
    const { group } = state;
    const waiting = session.view.busy ? ' aria-busy="true"' : '';
    if (inBasket(group)) {
      return `<button type="button" class="sm-btn sm-ghost" data-action="toggle-seat"${waiting}>${t('removeFromBasket')}</button>`;
    }
    if (!group.every(isFree)) return '';
    return `<button type="button" class="sm-btn sm-primary" data-action="toggle-seat"${waiting}>${add}</button>`;
  }

  /** Seats selected in the block: what they are and cost, the view from them, and keeping them. */
  function selectionCard(): string {
    const { group } = state;
    const one = group.length === 1;
    // The open block is named once, and seats of any other block in full.
    const elsewhere = group.some((s) => layout.seatBlock[s] !== state.block);
    const name = elsewhere ? seatName : placeOf;
    const scores = group.map(scoreOf);
    const c = categoryOf(blockOf(group[0]));
    const away = group.some((s) => isAwaySection(blockOf(s))) ? ` · ${t('awaySection')}` : '';
    const state_ = isFree(group[0]) ? '' : ` · ${seatStateLabel(group[0])}`;
    const picks = group
      .map(
        (s) =>
          `<li><button type="button" class="sm-pick" data-action="pick-seat" data-seat="${s}" aria-label="${t('remove')}: ${name(s)}">` +
          `<span>${name(s)}</span>${ICONS.remove}</button></li>`,
      )
      .join('');
    return (
      head(
        one ? name(group[0]) : i18n.count('selected', group.length),
        (group.every((s) => categoryOf(blockOf(s))) ? priceTag(priceLabel(group).total) : '') +
          `<button type="button" class="sm-round sm-quiet" data-action="clear-selection" aria-label="${t('clearSelection')}">${ICONS.close}</button>`,
      ) +
      (one
        ? `<p class="sm-sub">${c ? dot(c.color) : ''}${elsewhere ? '' : `${blockName(blockOf(group[0]))} · `}${scoreText(scores[0])}${away}${state_}</p>`
        : `<ul class="sm-picks">${picks}</ul>`) +
      `<div class="sm-actions">` +
      `<button type="button" class="sm-btn sm-ghost" data-action="see-view">${ICONS.eye}${t('viewFromHere')}</button>` +
      keepButton(t(one ? 'addToBasket' : 'addSeats')) +
      `</div>`
    );
  }

  /** Sitting in a seat: which one, what it costs, and booking it. */
  function seatCard(): string {
    const { group } = state;
    const one = group.length === 1;
    const block = blockOf(state.seat);
    const c = categoryOf(block);
    const onSale = group.every((s) => categoryOf(blockOf(s)));
    const price = onSale ? priceLabel(group) : null;
    const free = group.every(isFree);
    const about =
      `<p class="sm-sub">${c ? dot(c.color) : ''}${blockName(block)} · ${scoreText(scoreOf(state.seat))}` +
      `${isAwaySection(block) ? ` · ${t('awaySection')}` : ''}${free ? '' : ` · ${seatStateLabel(state.seat)}`}</p>`;
    // Neighbours are browsed as one place; scattered seats one view at a time.
    const views = isRun(group)
      ? `<div class="sm-line">${about}<button type="button" class="sm-link" data-action="next-row">${ICONS.up}${t('nextRow')}</button></div>`
      : `<div class="sm-views"><span>${t('viewFrom')}</span><ul class="sm-picks" aria-label="${t('viewFrom')}">` +
        group
          .map(
            (s) =>
              `<li><button type="button" class="sm-pick" data-action="view-from" data-seat="${s}" aria-pressed="${s === state.seat}">${(isSpread(group) ? seatName : placeOf)(s)}</button></li>`,
          )
          .join('') +
        `</ul></div>`;
    return (
      head(groupPlace(group), price ? priceTag(price.total) : '') +
      views +
      (price && !state.phone ? `<p class="sm-note">${price.note}</p>` : '') +
      `<div class="sm-actions">` +
      `<button type="button" class="sm-btn sm-ghost" data-action="go-block">${ICONS.back}${t(one ? 'backToSeat' : 'backToSeats')}</button>` +
      keepButton(t(one ? 'bookSeat' : 'bookSeats')) +
      `</div>`
    );
  }

  function renderDrawer(): void {
    const { hold, busy } = session.view;
    const waiting = busy ? ' aria-busy="true"' : '';
    const items = (hold?.seats ?? [])
      .map(
        ({ seat, totalMinor }) =>
          `<li><button type="button" class="sm-item" data-action="view-seat" data-seat="${seat}">` +
          `${dot(categoryOf(blockOf(seat))?.color ?? '')}<span>${seatName(seat)}</span><b>${i18n.price(totalMinor)}</b></button>` +
          `<button type="button" class="sm-round sm-quiet" data-action="remove-seat" data-seat="${seat}" aria-label="${t('remove')}: ${seatName(seat)}"${waiting}>${ICONS.close}</button></li>`,
      )
      .join('');
    swap(
      part('drawer'),
      (state.phone ? '' : `<h2>${t('basket')}</h2>`) +
        (hold === null || hold.seats.length === 0
          ? `<p class="sm-empty">${t('basketEmpty')}</p>`
          : `<ul class="sm-items">${items}</ul>` +
            `<dl class="sm-rows">` +
            `<div><dt>${t('subtotal')}</dt><dd>${i18n.price(hold.pricing.subtotalMinor)}</dd></div>` +
            `<div><dt>${t('serviceFee')}</dt><dd>${i18n.price(hold.pricing.feesMinor)}</dd></div>` +
            `<div class="sm-strong"><dt>${t('total')}</dt><dd data-part="total">${i18n.price(hold.pricing.totalMinor)}</dd></div>` +
            `</dl>` +
            `<button type="button" class="sm-btn sm-primary sm-block" data-action="checkout">${t('checkout')}</button>`) +
        `<p class="sm-note">${bookedBefore() > 0 ? fullText() : t(session.perCustomer ? 'matchLimit' : 'basketLimit', { n: i18n.number(maxSeats) })}</p>`,
    );
  }

  // -------------------------------------------------------------- minimap

  function buildMinimap(): void {
    const svg = part('minimap') as unknown as SVGSVGElement;
    const { viewBox, blocks } = mapOf(stadium.layout.shape, layout.blocks);
    svg.setAttribute('viewBox', viewBox);
    svg.innerHTML =
      `<rect x="-52.5" y="-34" width="105" height="68" rx="2" class="sm-map-pitch"/>` +
      `<line x1="0" y1="-34" x2="0" y2="34" class="sm-map-line"/><circle r="9.15" class="sm-map-line"/>` +
      blocks
        .map(
          ({ index, category, points }) =>
            `<polygon points="${points}" class="sm-map-block" data-action="map-block" data-block="${index}" ` +
            `data-category="${category}" tabindex="0" role="button" fill="${esc(categories.get(category)?.color ?? 'currentColor')}"><title></title></polygon>`,
        )
        .join('');
    renderMinimapState();
  }

  function renderMinimapState(): void {
    root.querySelectorAll<SVGPolygonElement>('.sm-map-block').forEach((el) => {
      const index = Number(el.dataset.block);
      const block = layout.blocks[index];
      el.classList.toggle('sm-active', index === state.block);
      el.classList.toggle('sm-dim', !wanted(block.category));
      const label = categoryOf(block) ? blockName(block) : `${blockName(block)} · ${t('notForSale')}`;
      el.setAttribute('aria-label', label);
      const title = el.querySelector('title');
      if (title) title.textContent = label;
    });
  }

  // --------------------------------------------------------------- events

  /** What is chosen on a sheet happens in the picture behind it. */
  const LEAVES_SHEET = new Set(['best-overall', 'map-block', 'rotate', 'tour', 'tool', 'view-seat', 'checkout', 'exit']);

  function handle(action: string, el: HTMLElement): void {
    if (LEAVES_SHEET.has(action)) closeSheets();
    switch (action) {
      case 'toggle-drawer':
        openSheet('basketSheet');
        break;
      case 'more':
        openSheet('moreSheet');
        break;
      case 'close-sheet':
        closeSheets();
        break;
      case 'exit':
        options.onExit?.();
        break;
      case 'rotate':
        if (state.mode !== 'stadium') enterStadium();
        scene?.setAutoRotate(!state.autoRotate);
        break;
      case 'tour':
        state.near = state.close = false;
        setMode('stadium', -1, []);
        scene?.startTour();
        break;
      case 'party':
        state.party = Math.min(maxSeats, Math.max(1, state.party + Number(el.dataset.step)));
        renderFinder();
        renderCard();
        break;
      case 'best-overall':
        // Seats among visiting supporters are only suggested to who opens their block.
        offer(
          bestRun(layout, isFree, layout.blocks.filter((b) => wanted(b.category) && !isAwaySection(b)), state.party, scoreOf),
        );
        break;
      case 'filter': {
        const id = Number(el.dataset.id);
        if (state.lit.has(id)) state.lit.delete(id);
        else state.lit.add(id);
        scene?.setFilter(state.lit.size > 0 ? state.lit : new Set(categories.keys()));
        renderLegend();
        renderMinimapState();
        break;
      }
      case 'go-stadium':
        enterStadium();
        break;
      case 'go-block':
        if (state.mode === 'seat') leaveSeat();
        break;
      case 'back':
        back();
        break;
      case 'enter':
        approach(state.block, pending());
        break;
      case 'see-view':
        enterSeats(state.group, state.seat);
        break;
      case 'clear-selection':
        clearSelection();
        break;
      case 'pick-seat':
        pickSeat(Number(el.dataset.seat));
        break;
      case 'view-from':
        enterSeats(state.group, Number(el.dataset.seat));
        break;
      case 'map-block':
        enterBlock(Number(el.dataset.block), pending());
        break;
      case 'best-seat':
        offer(bestRun(layout, isFree, [layout.blocks[state.block]], state.party, scoreOf));
        break;
      case 'toggle-seat':
        void toggleBasket(state.group).then((done) => {
          // Kept seats leave the selection: the next one touched starts a new one.
          if (done && state.mode === 'block') clearSelection();
        });
        break;
      case 'beside-left':
      case 'beside-right': {
        const group = beside(action === 'beside-left' ? 'left' : 'right');
        if (group.length > 0) enterSeats(group);
        break;
      }
      case 'next-row':
        offer(runInNextRow(layout, isFree, state.seat, state.group.length), state.group.length);
        break;
      case 'view-seat':
        visit(Number(el.dataset.seat));
        break;
      case 'remove-seat':
        void toggleBasket([Number(el.dataset.seat)]);
        break;
      case 'checkout':
        if (basket().length > 0 && !session.view.busy) options.onCheckout();
        break;
      case 'tool':
        options.tools?.find((tool) => tool.id === el.dataset.id)?.run();
        break;
    }
  }

  function visit(seat: number): void {
    closeSheets();
    enterSeats([seat]);
  }

  function renderAll(): void {
    renderStatic();
    renderStep();
    renderDrawer();
    part('hint').textContent = hintFor(state.mode);
  }

  function fail(reason: SeatPickerFailure, error: unknown): false {
    if (destroyed) return false;
    root.dataset.scene = 'failed';
    part('status').innerHTML =
      reason === 'webgl'
        ? `<p>${t('webglMissing')}</p>`
        : `<p>${t('loadFailed')}</p><button type="button" class="sm-btn sm-primary" data-action="reload">${t('retry')}</button>`;
    options.onFailure?.(reason, error);
    return false;
  }

  async function start(): Promise<boolean> {
    if (!webglAvailable()) return fail('webgl', null);
    try {
      layout = rebuildLayout(stadium.layout);
    } catch (error) {
      return fail('layout', error);
    }
    steps = new Steps(
      window.history,
      ({ mode, block, group, seat }) =>
        Boolean(layout.blocks[block]) &&
        group.every((s) => s >= 0 && s < layout.seatCount) &&
        (group.includes(seat) ? mode === 'block' || layout.seatBlock[seat] === block : mode === 'block' && group.length === 0),
      restore,
    );
    arrange();
    buildMinimap();
    renderAll();
    part('status').textContent = t('loading');
    root.dataset.scene = 'loading';

    try {
      await session.open();
    } catch (error) {
      return fail('data', error);
    }
    if (destroyed) return false;
    try {
      const { StadiumScene: Scene } = await sceneModule;
      if (destroyed) return false;
      cleanup.push(session.subscribe(onSession));
      scene = new Scene(
        part('scene'),
        layout,
        {
          shape: stadium.layout.shape,
          categories: offered,
          home: match.home,
          away: match.away,
          font: getComputedStyle(root).fontFamily,
        },
        session.view.status,
        {
          onBlockHover: (b, x, y) => showTooltip(b === null ? null : blockTooltip(layout.blocks[b]), x, y),
          onBlockPick: (b) => enterBlock(b, pending()),
          onSeatHover: (s, x, y) => showTooltip(s === null ? null : seatTooltip(s), x, y),
          onSeatPick: (s) => pickSeat(s),
          onSeatApproach: (s) => enterBlock(layout.seatBlock[s], pending(), s),
          rowLabel: (row) => `${t('row')} ${i18n.number(row)}`,
          onCloseChange: (close) => {
            state.close = close;
            if (state.mode === 'block' && state.group.length === 0) renderCard();
          },
          onAutoRotateChange: (on) => {
            state.autoRotate = on;
            renderTools();
          },
        },
      );
      await scene.ready;
    } catch (error) {
      scene?.dispose();
      scene = null;
      return fail('download', error);
    }
    if (destroyed) return false;
    root.dataset.scene = 'ready';
    part('status').textContent = '';
    renderDrawer();
    if (basket().length > 0) scene.setBasket(new Set(basket()));
    scene.setAutoRotate(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    renderStep();
    syncInsets();
    showTip();
    const observer = new ResizeObserver(() => {
      arrange();
      syncInsets();
    });
    for (const el of [root, part('chips'), part('dock')]) observer.observe(el);
    cleanup.push(() => observer.disconnect());

    steps.start();
    const onPopState = (e: PopStateEvent) => {
      // Leaving for another page is also a step back, but not one of the picker's.
      if (window.location.pathname === page) steps.popped(e.state);
    };
    window.addEventListener('popstate', onPopState);
    cleanup.push(() => window.removeEventListener('popstate', onPopState));

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if ((e.key === 'Enter' || e.key === ' ') && target.classList?.contains('sm-map-block')) {
        e.preventDefault();
        handle('map-block', target);
      } else if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) back();
    };
    document.addEventListener('keydown', onKeyDown);
    cleanup.push(() => document.removeEventListener('keydown', onKeyDown));
    return true;
  }

  root.addEventListener('click', (e) => {
    const el = (e.target as Element).closest<HTMLElement>('[data-action]');
    const action = el?.dataset.action;
    if (!el || !action) return;
    // Leaving works at any time; everything else needs the stadium.
    if (action === 'exit') handle(action, el);
    else if (action === 'reload') window.location.reload();
    else if (root.dataset.scene === 'ready') handle(action, el);
  });

  return {
    root,
    slot: part('slot'),
    about: part('about'),
    // Not before the caller has the picker in hand, or a failure would reach it first.
    ready: Promise.resolve().then(start),
    setLang(lang) {
      i18n = createI18n(lang, options.currency, match.timeZone);
      renderAll();
      scene?.labelRows();
    },
    visit,
    describe: seatName,
    notify: toast,
    locate(seat) {
      const at = scene?.locate(seat);
      return at && root.contains(document.elementFromPoint(at.x, at.y)) ? at : null;
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      for (const undo of cleanup) undo();
      scene?.dispose();
      root.remove();
    },
  };
}
