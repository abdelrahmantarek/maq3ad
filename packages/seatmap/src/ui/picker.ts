import { HoldRefused, type SeatEvent, type SeatSession } from '../data/seatSession';
import {
  bestRun,
  nextRun,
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
import type { StadiumScene, ViewMode } from '../scene/StadiumScene';
import { Steps, type Step } from './steps';
import { buildRoot, ICONS } from './template';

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
  /** Empty place in the top bar, always visible, for the caller to fill (a countdown). */
  readonly slot: HTMLElement;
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

interface CloseWatcherLike {
  onclose: (() => void) | null;
  destroy(): void;
}

/** Below this width the panels are stacked: see picker.css. */
const isStacked = (width: number, height: number) => width <= 540 || (width <= 720 && height > 420);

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

  const categories = new Map(options.categories.map((c) => [c.id, c]));
  const state = {
    mode: 'stadium' as ViewMode,
    block: -1,
    /** Seat the camera is in, or the one selected in the block view. */
    seat: -1,
    /** Neighbouring seats offered or selected together; always includes `seat`. */
    group: [] as number[],
    /** How many seats the visitor wants next to each other. */
    party: 1,
    filter: new Set(options.categories.map((c) => c.id)),
    drawerOpen: false,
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
    if (!isRun(group)) return t('selectedCount', { n: i18n.number(group.length) });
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
  const bestLabel = () =>
    state.party === 1 ? t('bestSeat') : state.party === 2 ? t('bestPair') : t('bestGroup', { n: i18n.number(state.party) });
  const touch = window.matchMedia('(pointer: coarse)').matches;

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
      `<span>${t('freeSeats', { n: i18n.number(freeCount(block)) })}</span>`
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
    renderCrumbs();
    renderCard();
    renderMinimapState();
    part('hint').textContent = hintFor(mode);
    syncInsets();
    steps.track({ mode, block, group, seat });
  }

  function enterStadium(): void {
    scene?.flyToStadium();
    setMode('stadium', -1, []);
  }

  /** Opens a block: all of it, or close to one seat. Seats selected so far can come along. */
  function enterBlock(block: number, group: number[] = [], focus = -1): void {
    scene?.flyToBlock(block, group, focus);
    setMode('block', block, group, lastPicked(group, focus));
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

  /** Back to the block, with the seats still selected unless they were taken. */
  function leaveSeat(): void {
    const group = pending();
    enterBlock(state.block, group, group.includes(state.seat) ? state.seat : -1);
  }

  /** Returns to a step the visitor has been at before. */
  function restore(step: Step): void {
    state.drawerOpen = false;
    renderDrawer();
    if (step.mode === 'seat') enterSeats(step.group, step.seat);
    else if (step.mode === 'block') {
      const group = step.group.filter(isFree);
      enterBlock(step.block, group, group.includes(step.seat) ? step.seat : -1);
    } else enterStadium();
  }

  /** Tells the camera how much of a phone screen the panels are covering. */
  function syncInsets(): void {
    if (!scene) return;
    const box = root.getBoundingClientRect();
    if (!isStacked(box.width, box.height)) {
      scene.setInsets(0, 0);
      return;
    }
    const panel = part(state.mode === 'stadium' ? 'legendPanel' : 'card').getBoundingClientRect();
    const top = part('topbar').getBoundingClientRect().bottom - box.top;
    scene.setInsets(top, Math.max(0, box.bottom - panel.top));
  }

  function back(): void {
    if (state.drawerOpen) {
      state.drawerOpen = false;
      renderDrawer();
    } else if (state.mode === 'seat') leaveSeat();
    else if (state.mode === 'block') enterStadium();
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

  /** Adds the seats that are missing, or removes them all if none is. */
  async function toggleBasket(seats: number[]): Promise<void> {
    if (session.view.busy) return;
    const kept = basket();
    const missing = seats.filter((s) => !kept.includes(s));
    if (missing.some((s) => statusOf(s) !== SEAT_FREE)) return;
    if (missing.length > session.view.room) {
      toast(fullText());
      return;
    }
    try {
      await session.setHold(missing.length > 0 ? [...kept, ...missing] : kept.filter((s) => !seats.includes(s)));
    } catch (error) {
      if (destroyed) return;
      // Seats somebody else was faster to are explained where they are taken out.
      if (error instanceof HoldRefused && error.seats.length > 0) return;
      toast(error instanceof HoldRefused && error.message ? error.message : t('holdFailed'));
    }
  }

  /** Seats taken by somebody else while the visitor was choosing them leave the selection. */
  function dropTaken(changed: readonly number[]): void {
    const gone = state.group.filter((s) => changed.includes(s) && statusOf(s) === SEAT_SOLD);
    if (gone.length === 0) {
      renderCard();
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
    renderBasketButton();
    renderCard();
    renderDrawer();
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
    part('exit').hidden = !options.onExit;
    part('exit').setAttribute('aria-label', t('exit'));
    part('basketLabel').textContent = t('basket');
    part('legendTitle').textContent = t('legendTitle');
    part('legendHint').textContent = t('finderHint');
    part('minimapTitle').textContent = t('minimapTitle');
    part('crumbsNav').setAttribute('aria-label', t('stadium'));
    part('backLabel').textContent = t('back');
    renderTools();
    renderLegend();
    renderFinder();
    renderBasketButton();
  }

  function renderBasketButton(): void {
    const n = i18n.number(basket().length);
    part('basketCount').textContent = n;
    part('basketBtn').setAttribute('aria-label', t('basketOpen', { n }));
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
    const extra = (options.tools ?? [])
      .map(
        ({ id, label }) =>
          `<button class="sm-btn sm-ghost" type="button" data-action="tool" data-id="${id}">${esc(label[i18n.lang])}</button>`,
      )
      .join('');
    swap(
      part('tools'),
      `<button class="sm-btn sm-ghost sm-overview-only" type="button" data-action="rotate" aria-pressed="${state.autoRotate}">${t('autoRotate')}</button>` +
        `<button class="sm-btn sm-ghost sm-overview-only" type="button" data-action="tour">${t('tour')}</button>` +
        extra,
    );
  }

  function renderLegend(): void {
    const chips = options.categories
      .map((c) => {
        const on = state.filter.has(c.id);
        return (
          `<li><button type="button" class="sm-chip" data-action="filter" data-id="${c.id}" aria-pressed="${on}">` +
          `${dot(c.color)}<span>${esc(c.name[i18n.lang])}</span><b>${i18n.price(c.totalMinor)}</b></button></li>`
        );
      })
      .join('');
    swap(part('legend'), chips);
  }

  function renderCrumbs(): void {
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

  function renderCard(): void {
    const el = part('card');
    if (state.mode === 'stadium') {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    el.hidden = false;
    swap(el, state.mode === 'seat' ? seatCard() : state.group.length > 0 ? selectionCard() : blockCard());
  }

  function blockCard(): string {
    const block = layout.blocks[state.block];
    const c = categoryOf(block);
    if (!c) {
      return (
        `<div class="sm-card-head"><h2>${blockName(block)}</h2></div>` +
        `<p class="sm-sub">${t('tier')} ${i18n.number(block.tier)} · ${t('notForSale')}</p>`
      );
    }
    const free = freeCount(block);
    const key = (color: string, label: string) => `<li>${dot(color)}${label}</li>`;
    return (
      `<div class="sm-card-head"><h2>${blockName(block)}</h2><b class="sm-price">${i18n.price(c.totalMinor)}</b></div>` +
      `<p class="sm-sub">${categoryName(block, c)} · ${t('tier')} ${i18n.number(block.tier)} · ${t('freeSeats', { n: i18n.number(free) })}</p>` +
      `<ul class="sm-key">${key(c.color, t('available'))}${key('#5b677a', t('sold'))}${key('#19cdb8', t('inBasket'))}${key('#fb7185', t('yours'))}</ul>` +
      partyControl() +
      `<div class="sm-actions">` +
      `<button type="button" class="sm-btn sm-primary" data-action="best-seat" ${free === 0 ? 'disabled' : ''}>${bestLabel()}</button>` +
      `</div>`
    );
  }

  /** The same card from the first seat on, so that it never changes height between picks. */
  function selectionCard(): string {
    const { group } = state;
    // The open block is named once, and seats of any other block in full.
    const elsewhere = group.some((s) => layout.seatBlock[s] !== state.block);
    const name = elsewhere ? seatName : placeOf;
    const where = elsewhere ? '' : `${blockName(layout.blocks[state.block])} · `;
    const scores = group.map(scoreOf);
    const [low, high] = [Math.min(...scores), Math.max(...scores)].map(i18n.number);
    const score = `${t('viewScore')} ${low === high ? low : `${low}–${high}`}/${i18n.number(100)}`;
    const prices = new Set(group.map((s) => categoryOf(blockOf(s))?.totalMinor));
    const colors = new Set(group.map((s) => categoryOf(blockOf(s))?.color));
    const away = group.some((s) => isAwaySection(blockOf(s))) ? `${t('awaySection')} · ` : '';
    // A seat that is taken already is looked at on its own.
    const about = !isFree(group[0])
      ? `${seatStateLabel(group[0])} · `
      : prices.size === 1
        ? `${t('perSeat', { price: i18n.price(priceOf(group[0])) })} · `
        : '';
    const picks = group
      .map(
        (s) =>
          `<li><button type="button" class="sm-pick" data-action="pick-seat" data-seat="${s}" aria-label="${t('remove')}: ${name(s)}">` +
          `<span>${name(s)}</span>${ICONS.remove}</button></li>`,
      )
      .join('');
    return (
      `<div class="sm-card-head"><h2>${t('selectedCount', { n: i18n.number(group.length) })}</h2>` +
      `<b class="sm-price">${group.every((s) => categoryOf(blockOf(s))) ? priceLabel(group).total : ''}</b></div>` +
      `<p class="sm-sub">${colors.size === 1 ? dot([...colors][0] ?? '') : ''}${where}${away}${about}${score}</p>` +
      `<ul class="sm-picks">${picks}</ul>` +
      `<div class="sm-actions sm-pair">` +
      `<button type="button" class="sm-btn sm-primary" data-action="confirm-seats">${t('confirmSeats')}</button>` +
      `<button type="button" class="sm-btn sm-ghost" data-action="clear-selection">${t('clearSelection')}</button>` +
      `</div>`
    );
  }

  function seatCard(): string {
    const { group } = state;
    const block = blockOf(state.seat);
    const c = categoryOf(block);
    const score = scoreOf(state.seat);
    const inBasket = group.every((s) => basket().includes(s));
    const onSale = group.every((s) => categoryOf(blockOf(s)));
    const free = onSale && group.every((s) => statusOf(s) === SEAT_FREE);
    const price = onSale ? priceLabel(group) : null;
    const { busy } = session.view;
    const waiting = busy ? ' aria-busy="true"' : '';
    const buttons = !free
      ? ''
      : inBasket
        ? `<button type="button" class="sm-btn sm-ghost" data-action="toggle-seat"${waiting}>${t('removeFromBasket')}</button>` +
          `<button type="button" class="sm-btn sm-primary" data-action="checkout">${t('checkout')}</button>`
        : `<button type="button" class="sm-btn sm-primary" data-action="toggle-seat"${waiting}>${t('addToBasket')}</button>`;
    return (
      `<div class="sm-card-head"><h2>${groupPlace(group)}</h2>` +
      `<p class="sm-score" role="img" aria-label="${t('viewScore')}: ${score}/100"><span>${t('viewScore')}</span> <b>${i18n.number(score)}<small>/${i18n.number(100)}</small></b></p></div>` +
      `<p class="sm-sub">${c ? dot(c.color) : ''}${blockName(block)} · ${c ? `${categoryName(block, c)} · ` : ''}${seatStateLabel(state.seat)}</p>` +
      `<i class="sm-bar" aria-hidden="true"><i data-fill="${score}"></i></i>` +
      (price ? `<div class="sm-buy"><p><b class="sm-price">${price.total}</b><small>${price.note}</small></p>${buttons}</div>` : '') +
      // Neighbours are browsed as one place; scattered seats one view at a time.
      (isRun(group)
        ? `<div class="sm-actions sm-even">` +
          `<button type="button" class="sm-btn sm-ghost" data-action="next-seat">${t(group.length > 1 ? 'nextGroup' : 'nextSeat')}</button>` +
          `<button type="button" class="sm-btn sm-ghost" data-action="next-row">${t('nextRow')}</button>` +
          `</div>`
        : `<div class="sm-views"><span>${t('viewFrom')}</span><ul class="sm-picks" aria-label="${t('viewFrom')}">` +
          group
            .map(
              (s) =>
                `<li><button type="button" class="sm-pick" data-action="view-from" data-seat="${s}" aria-pressed="${s === state.seat}">${(isSpread(group) ? seatName : placeOf)(s)}</button></li>`,
            )
            .join('') +
          `</ul></div>`)
    );
  }

  /** Lets the phone's back button close the basket, where the browser supports it. */
  let drawerWatcher: CloseWatcherLike | null = null;
  function watchDrawer(): void {
    const { CloseWatcher } = window as { CloseWatcher?: new () => CloseWatcherLike };
    if (state.drawerOpen && !drawerWatcher && CloseWatcher) {
      drawerWatcher = new CloseWatcher();
      drawerWatcher.onclose = () => {
        drawerWatcher = null;
        state.drawerOpen = false;
        renderDrawer();
      };
    } else if (!state.drawerOpen && drawerWatcher) {
      drawerWatcher.onclose = null;
      drawerWatcher.destroy();
      drawerWatcher = null;
    }
  }

  function renderDrawer(): void {
    watchDrawer();
    const el = part('drawer');
    el.hidden = !state.drawerOpen;
    part('basketBtn').setAttribute('aria-expanded', String(state.drawerOpen));
    if (!state.drawerOpen) {
      el.innerHTML = '';
      return;
    }
    const { hold, busy } = session.view;
    const waiting = busy ? ' aria-busy="true"' : '';
    const items = (hold?.seats ?? [])
      .map(
        ({ seat, totalMinor }) =>
          `<li><button type="button" class="sm-item" data-action="view-seat" data-seat="${seat}">` +
          `${dot(categoryOf(blockOf(seat))?.color ?? '')}<span>${seatName(seat)}</span><b>${i18n.price(totalMinor)}</b></button>` +
          `<button type="button" class="sm-btn sm-ghost sm-small" data-action="remove-seat" data-seat="${seat}" aria-label="${t('remove')}: ${seatName(seat)}"${waiting}>${t('remove')}</button></li>`,
      )
      .join('');
    swap(
      el,
      `<div class="sm-drawer-head"><h2>${t('basket')}</h2>` +
        `<button type="button" class="sm-btn sm-ghost sm-small" data-action="toggle-drawer">${t('close')}</button></div>` +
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
      el.classList.toggle('sm-dim', !state.filter.has(block.category));
      const label = categoryOf(block) ? blockName(block) : `${blockName(block)} · ${t('notForSale')}`;
      el.setAttribute('aria-label', label);
      const title = el.querySelector('title');
      if (title) title.textContent = label;
    });
  }

  // --------------------------------------------------------------- events

  function handle(action: string, el: HTMLElement): void {
    switch (action) {
      case 'toggle-drawer':
        state.drawerOpen = !state.drawerOpen;
        renderDrawer();
        break;
      case 'rotate':
        if (state.mode !== 'stadium') enterStadium();
        scene?.setAutoRotate(!state.autoRotate);
        break;
      case 'tour':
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
          bestRun(layout, isFree, layout.blocks.filter((b) => state.filter.has(b.category) && !isAwaySection(b)), state.party, scoreOf),
        );
        break;
      case 'filter': {
        const id = Number(el.dataset.id);
        if (state.filter.has(id)) state.filter.delete(id);
        else state.filter.add(id);
        scene?.setFilter(state.filter);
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
      case 'confirm-seats':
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
        void toggleBasket(state.group);
        break;
      case 'next-seat':
        offer(nextRun(layout, isFree, state.group[state.group.length - 1], state.group.length), state.group.length);
        break;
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
    state.drawerOpen = false;
    renderDrawer();
    enterSeats([seat]);
  }

  function renderAll(): void {
    renderStatic();
    renderCrumbs();
    renderCard();
    renderDrawer();
    renderMinimapState();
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
          categories: options.categories,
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
    renderBasketButton();
    if (basket().length > 0) scene.setBasket(new Set(basket()));
    scene.setAutoRotate(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    syncInsets();
    const observer = new ResizeObserver(() => syncInsets());
    for (const name of ['topbar', 'legendPanel', 'card'] as const) observer.observe(part(name));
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
    if (action === 'exit') options.onExit?.();
    else if (action === 'reload') window.location.reload();
    else if (root.dataset.scene === 'ready') handle(action, el);
  });

  return {
    root,
    slot: part('slot'),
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
      drawerWatcher?.destroy();
      scene?.dispose();
      root.remove();
    },
  };
}
