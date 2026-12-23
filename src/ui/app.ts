import { categoryById, venue, type Lang } from '../config/venue';
import { BasketStore } from '../data/basketStore';
import { browserStore, LocalBookingRepository, SeatUnavailableError, type Booking } from '../data/bookingRepository';
import { ellipsePoint } from '../domain/geometry';
import {
  bestRun,
  buildLayout,
  computeSold,
  findSeatIndex,
  nextRun,
  runInNextRow,
  SEAT_FREE,
  SEAT_MINE,
  SEAT_SOLD,
  seatId,
  type Block,
} from '../domain/layout';
import { basketTotals, canAddToBasket, seatTotal } from '../domain/pricing';
import { toggleSeat } from '../domain/selection';
import { viewScore } from '../domain/viewScore';
import { formatDateTime, formatLabel, formatMoney, formatNumber, getLang, initialLang, setLang, t } from '../i18n';
import type { StadiumScene, ViewMode } from '../scene/StadiumScene';
import { Steps, type Step } from './steps';
import { ticketPattern } from './ticket';

// Requested right away so the panels can appear while the 3D code downloads.
const sceneModule = import('../scene/StadiumScene');
sceneModule.catch(() => undefined);

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
};

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

interface CloseWatcherLike {
  onclose: (() => void) | null;
  destroy(): void;
}

function webglAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export async function startApp(): Promise<void> {
  setLang(initialLang());

  if (!webglAvailable()) {
    document.body.dataset.scene = 'failed';
    $('sceneStatus').textContent = t('webglMissing');
    return;
  }

  const layout = buildLayout(venue);
  const status = computeSold(layout, venue.soldSeed);
  const storage = browserStore();
  const repo = new LocalBookingRepository(storage);
  const basketStore = new BasketStore(storage);
  const fee = venue.serviceFeeRate;
  const money = (n: number) => formatMoney(n, venue.currency);

  for (const booking of await repo.list()) {
    for (const id of booking.seatIds) {
      const i = findSeatIndex(layout, id);
      if (i >= 0) status[i] = SEAT_MINE;
    }
  }

  const state = {
    mode: 'stadium' as ViewMode,
    block: -1,
    /** Seat the camera is in, or the one selected in the block view. */
    seat: -1,
    /** Neighbouring seats offered or selected together; always includes `seat`. */
    group: [] as number[],
    /** How many seats the visitor wants next to each other. */
    party: 1,
    basket: basketStore
      .load()
      .map((id) => findSeatIndex(layout, id))
      .filter((i) => i >= 0 && status[i] === SEAT_FREE)
      .slice(0, venue.maxSeatsPerOrder),
    filter: new Set(venue.categories.map((c) => c.id)),
    drawerOpen: false,
    autoRotate: false,
    payment: 'card',
  };

  let scene: StadiumScene;
  const steps = new Steps(
    window.history,
    ({ mode, block, group, seat }) =>
      Boolean(layout.blocks[block]) &&
      group.every((s) => s >= 0 && s < layout.seatCount) &&
      (group.includes(seat) ? mode === 'block' || layout.seatBlock[seat] === block : mode === 'block' && group.length === 0),
    restore,
  );

  // --------------------------------------------------------------- helpers

  const blockOf = (seat: number): Block => layout.blocks[layout.seatBlock[seat]];
  const priceOf = (seat: number) => categoryById(blockOf(seat).category).price;
  const scoreOf = (seat: number) =>
    viewScore(layout.pos[seat * 3], layout.pos[seat * 3 + 1], layout.pos[seat * 3 + 2]);
  const freeCount = (block: Block) => {
    let n = 0;
    for (let i = block.seatStart; i < block.seatStart + block.seatCount; i++) if (status[i] === SEAT_FREE) n++;
    return n;
  };
  const blockName = (block: Block) => `${t('block')} ${formatLabel(block.label)}`;
  const placeOf = (seat: number) =>
    `${t('row')} ${formatNumber(layout.seatRow[seat])} · ${t('seat')} ${formatNumber(layout.seatNum[seat])}`;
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
    if (!isRun(group)) return t('selectedCount', { n: formatNumber(group.length) });
    const [first, last] = [group[0], group[group.length - 1]];
    return `${t('row')} ${formatNumber(layout.seatRow[first])} · ${t('seats')} ${formatNumber(layout.seatNum[first])}–${formatNumber(layout.seatNum[last])}`;
  };
  /** Can still be offered: not sold, and not already in the visitor's basket. */
  const isFree = (seat: number) => status[seat] === SEAT_FREE && !state.basket.includes(seat);
  const middleOf = (group: number[]) => group[group.length >> 1];
  /** Seats selected so far that can still come along to another block. */
  const pending = () => (state.mode === 'stadium' ? [] : state.group.filter(isFree));
  /** The seat a selection is seen from first: the one just touched, else the one before it. */
  const lastPicked = (group: number[], seat: number) =>
    group.includes(seat) ? seat : group.includes(state.seat) ? state.seat : (group[group.length - 1] ?? -1);
  const totalOf = (group: number[]) => basketTotals(group.map((s) => ({ price: priceOf(s) })), fee).total;
  const bestLabel = () =>
    state.party === 1 ? t('bestSeat') : state.party === 2 ? t('bestPair') : t('bestGroup', { n: formatNumber(state.party) });
  const touch = window.matchMedia('(pointer: coarse)').matches;

  /** Replaces a panel's content without dropping keyboard focus from it. */
  function swap(el: HTMLElement, html: string): void {
    const active = document.activeElement;
    const focused = active instanceof HTMLElement && el.contains(active) ? active.dataset : null;
    el.innerHTML = html;
    if (!focused?.action) return;
    const step = focused.step ? `[data-step="${focused.step}"]` : '';
    const id = focused.id ? `[data-id="${focused.id}"]` : '';
    const find = (seat: string) => el.querySelector<HTMLElement>(`[data-action="${focused.action}"]${step}${id}${seat}`);
    (find(focused.seat ? `[data-seat="${focused.seat}"]` : '') ?? find(''))?.focus();
  }

  let toastTimer = 0;
  function toast(message: string): void {
    const el = $('toast');
    el.textContent = message;
    el.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => (el.hidden = true), 4200);
  }

  function showTooltip(html: string | null, x: number, y: number): void {
    const el = $('tooltip');
    if (html === null) {
      el.hidden = true;
      return;
    }
    el.innerHTML = html;
    el.hidden = false;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    el.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, x + 14))}px`;
    el.style.top = `${Math.max(8, Math.min(window.innerHeight - h - 8, y + 16))}px`;
  }

  function blockTooltip(block: Block): string {
    const c = categoryById(block.category);
    return (
      `<b>${blockName(block)}</b>` +
      `<span><i class="dot" style="background:${c.color}"></i>${esc(c.name[getLang()])} · ${money(seatTotal(c.price, fee))}</span>` +
      `<span>${t('freeSeats', { n: formatNumber(freeCount(block)) })}</span>`
    );
  }

  function seatStateLabel(seat: number): string {
    if (status[seat] === SEAT_MINE) return t('yours');
    if (status[seat] === SEAT_SOLD) return t('sold');
    return state.basket.includes(seat) ? t('inBasket') : t('available');
  }

  function seatTooltip(seat: number): string {
    const free = status[seat] === SEAT_FREE;
    return (
      `<b>${layout.seatBlock[seat] === state.block ? placeOf(seat) : seatName(seat)}</b>` +
      `<span>${seatStateLabel(seat)}${free ? ` · ${money(seatTotal(priceOf(seat), fee))}` : ''}</span>` +
      (free ? `<span>${t('viewScore')}: ${formatNumber(scoreOf(seat))}/${formatNumber(100)}</span>` : '')
    );
  }

  // ------------------------------------------------------------ navigation

  const hintFor = (mode: ViewMode) =>
    mode === 'block'
      ? t(state.group.length > 0 ? 'hintSelected' : touch ? 'hintBlockTouch' : 'hintBlock')
      : mode === 'stadium'
        ? t(touch ? 'hintStadiumTouch' : 'hintStadium')
        : t(touch ? 'hintSeatTouch' : 'hintSeat');

  function setMode(mode: ViewMode, block: number, group: number[], seat = -1): void {
    state.mode = mode;
    state.block = block;
    state.group = group;
    state.seat = seat;
    document.body.dataset.mode = mode;
    renderCrumbs();
    renderCard();
    renderMinimapState();
    $('hint').textContent = hintFor(mode);
    syncInsets();
    steps.track({ mode, block, group, seat });
  }

  function enterStadium(): void {
    scene.flyToStadium();
    setMode('stadium', -1, []);
  }

  /** Opens a block: all of it, or close to one seat. Seats selected so far can come along. */
  function enterBlock(block: number, group: number[] = [], focus = -1): void {
    scene.flyToBlock(block, group, focus);
    setMode('block', block, group, lastPicked(group, focus));
  }

  /** Sits in one seat of a group; from the middle unless told otherwise. */
  function enterSeats(group: number[], from = -1): void {
    const seat = group.includes(from) ? from : middleOf(group);
    scene.flyToSeat(seat);
    setMode('seat', layout.seatBlock[seat], group, seat);
  }

  /** Same as enterSeats, but explains itself when there are no `count` such seats. */
  function offer(group: number[], count = state.party): void {
    if (group.length > 0) enterSeats(group);
    else toast(t('noGroup', { n: formatNumber(count) }));
  }

  /**
   * Adds one seat to the selection, or takes it out again. Confirming comes
   * next. A seat already in the basket or booked can only be looked at alone.
   */
  function pickSeat(seat: number): void {
    if (status[seat] === SEAT_SOLD) {
      toast(t('seatSold'));
      return;
    }
    const group = toggleSeat(state.group, seat, isFree, venue.maxSeatsPerOrder - state.basket.length);
    if (group === 'apart') {
      toast(t(status[seat] === SEAT_MINE ? 'seatYours' : 'seatInBasket'));
      return;
    }
    if (group === 'full') {
      toast(t('basketFull', { n: formatNumber(venue.maxSeatsPerOrder) }));
      return;
    }
    $('toast').hidden = true;
    // A seat added across the aisle opens its own block, and the rest stay selected.
    const block = group.includes(seat) ? layout.seatBlock[seat] : state.block;
    if (block === state.block) scene.select(group);
    else scene.holdBlock(block, group);
    setMode('block', block, group, lastPicked(group, seat));
  }

  function clearSelection(): void {
    scene.select([]);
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
    if (dialog.open) dialog.close();
    if (step.mode === 'seat') enterSeats(step.group, step.seat);
    else if (step.mode === 'block') {
      const group = step.group.filter(isFree);
      enterBlock(step.block, group, group.includes(step.seat) ? step.seat : -1);
    } else enterStadium();
  }

  /** Tells the camera how much of a phone screen the panels are covering. */
  function syncInsets(): void {
    if (!window.matchMedia('(max-width: 720px)').matches) {
      scene.setInsets(0, 0);
      return;
    }
    const panel = $(state.mode === 'stadium' ? 'legendPanel' : 'card').getBoundingClientRect();
    const top = $('topbar').getBoundingClientRect().bottom;
    scene.setInsets(top, Math.max(0, window.innerHeight - panel.top));
  }

  function back(): void {
    if (state.drawerOpen) {
      state.drawerOpen = false;
      renderDrawer();
    } else if (state.mode === 'seat') leaveSeat();
    else if (state.mode === 'block') enterStadium();
  }

  // ---------------------------------------------------------------- basket

  function syncBasket(): void {
    basketStore.save(state.basket.map((s) => seatId(layout, s)));
    scene.setBasket(new Set(state.basket));
    renderBasketButton();
    renderCard();
    renderDrawer();
  }

  /** Adds the seats that are missing, or removes them all if none is. */
  function toggleBasket(seats: number[]): void {
    const missing = seats.filter((s) => !state.basket.includes(s));
    if (missing.length === 0) state.basket = state.basket.filter((s) => !seats.includes(s));
    else if (missing.some((s) => status[s] !== SEAT_FREE)) return;
    else if (!canAddToBasket(state.basket.length + missing.length - 1, venue.maxSeatsPerOrder)) {
      toast(t('basketFull', { n: formatNumber(venue.maxSeatsPerOrder) }));
      return;
    } else state.basket.push(...missing);
    syncBasket();
  }

  // --------------------------------------------------------------- render

  function renderStatic(): void {
    const lang = getLang();
    const { home, away, competition, kickoff } = venue.fixture;
    document.title = t('appTitle');
    $('scene').setAttribute('aria-label', t('sceneLabel'));
    $('homeName').textContent = home.name[lang];
    $('awayName').textContent = away.name[lang];
    $('homeDot').style.background = home.colors[0];
    $('awayDot').style.background = away.colors[0];
    $('vs').textContent = t('vs');
    $('fixtureMeta').textContent = `${competition[lang]} · ${venue.name[lang]} · ${formatDateTime(kickoff)}`;
    $('langLabel').textContent = t('langSwitch');
    $('langShort').textContent = t('langShort');
    $('langBtn').setAttribute('aria-label', t('langSwitchLabel'));
    $('basketLabel').textContent = t('basket');
    $('legendTitle').textContent = t('legendTitle');
    $('legendHint').textContent = t('finderHint');
    $('minimapTitle').textContent = t('minimapTitle');
    $('crumbsNav').setAttribute('aria-label', t('stadium'));
    $('backLabel').textContent = t('back');
    $('tourBtn').textContent = t('tour');
    $('bookingsBtn').textContent = t('myBookings');
    renderTools();
    renderLegend();
    renderFinder();
    renderBasketButton();
  }

  function renderBasketButton(): void {
    $('basketCount').textContent = formatNumber(state.basket.length);
    $('basketBtn').setAttribute('aria-label', t('basketOpen', { n: formatNumber(state.basket.length) }));
  }

  /** Party size stepper, shared by the overview and the block card. */
  function partyControl(): string {
    const step = (by: number, label: string, sign: string, off: boolean) =>
      `<button type="button" data-action="party" data-step="${by}" aria-label="${label}" ${off ? 'disabled' : ''}>${sign}</button>`;
    return (
      `<div class="party" role="group" aria-label="${t('party')}"><span>${t('party')}</span><div class="stepper">` +
      step(-1, t('partyLess'), '−', state.party <= 1) +
      `<output aria-live="polite">${formatNumber(state.party)}</output>` +
      step(1, t('partyMore'), '+', state.party >= venue.maxSeatsPerOrder) +
      `</div></div>`
    );
  }

  function renderFinder(): void {
    swap(
      $('finder'),
      partyControl() + `<button type="button" class="btn primary" data-action="best-overall">${bestLabel()}</button>`,
    );
  }

  function renderTools(): void {
    const btn = $('rotateBtn');
    btn.textContent = t('autoRotate');
    btn.setAttribute('aria-pressed', String(state.autoRotate));
  }

  function renderLegend(): void {
    const lang = getLang();
    const chips = venue.categories
      .map((c) => {
        const on = state.filter.has(c.id);
        return (
          `<li><button type="button" class="chip" data-action="filter" data-id="${c.id}" aria-pressed="${on}">` +
          `<i class="dot" style="background:${c.color}"></i><span>${esc(c.name[lang])}</span>` +
          `<b>${money(seatTotal(c.price, fee))}</b></button></li>`
        );
      })
      .join('');
    swap($('legend'), chips);
  }

  function renderCrumbs(): void {
    const items: string[] = [];
    const link = (action: string, label: string, current: boolean) =>
      current
        ? `<li aria-current="page">${label}</li>`
        : `<li><button type="button" class="crumb" data-action="${action}">${label}</button></li>`;
    items.push(link('go-stadium', esc(venue.name[getLang()]), state.mode === 'stadium'));
    if (state.block >= 0) {
      items.push(link('go-block', blockName(layout.blocks[state.block]), state.mode === 'block'));
    }
    if (state.mode === 'seat') {
      items.push(link('', groupPlace(state.group), true));
    }
    $('crumbs').innerHTML = items.join('');
  }

  function renderCard(): void {
    const el = $('card');
    if (state.mode === 'stadium') {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    el.hidden = false;
    const lang = getLang();

    if (state.mode === 'block') {
      const { group } = state;
      if (group.length > 0) {
        // The open block is named once, and seats of any other block in full.
        const elsewhere = group.some((s) => layout.seatBlock[s] !== state.block);
        const name = elsewhere ? seatName : placeOf;
        const where = elsewhere ? '' : `${blockName(layout.blocks[state.block])} · `;
        const scores = group.map(scoreOf);
        const [low, high] = [Math.min(...scores), Math.max(...scores)].map(formatNumber);
        const score = `${t('viewScore')} ${low === high ? low : `${low}–${high}`}/${formatNumber(100)}`;
        const prices = new Set(group.map(priceOf));
        const colors = new Set(group.map((s) => categoryById(blockOf(s).category).color));
        // A seat that is taken already is looked at on its own.
        const about = !isFree(group[0])
          ? `${seatStateLabel(group[0])} · `
          : prices.size === 1
            ? `${t('perSeat', { price: money(seatTotal(priceOf(group[0]), fee)) })} · `
            : '';
        const picks = group
          .map(
            (s) =>
              `<li><button type="button" class="pick" data-action="pick-seat" data-seat="${s}" aria-label="${t('remove')}: ${name(s)}">` +
              `<span>${name(s)}</span><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" /></svg></button></li>`,
          )
          .join('');
        swap(
          el,
          // The same card from the first seat on, so that it never changes height between picks.
          `<div class="card-head"><h2>${t('selectedCount', { n: formatNumber(group.length) })}</h2>` +
            `<b class="price">${money(totalOf(group))}</b></div>` +
            `<p class="sub">${colors.size === 1 ? `<i class="dot" style="background:${[...colors][0]}"></i>` : ''}${where}${about}${score}</p>` +
            `<ul class="picks">${picks}</ul>` +
            `<div class="actions pair">` +
            `<button type="button" class="btn primary" data-action="confirm-seats">${t('confirmSeats')}</button>` +
            `<button type="button" class="btn ghost" data-action="clear-selection">${t('clearSelection')}</button>` +
            `</div>`,
        );
        return;
      }
      const block = layout.blocks[state.block];
      const c = categoryById(block.category);
      const free = freeCount(block);
      const key = (color: string, label: string) => `<li><i class="dot" style="background:${color}"></i>${label}</li>`;
      swap(
        el,
        `<div class="card-head"><h2>${blockName(block)}</h2><b class="price">${money(seatTotal(c.price, fee))}</b></div>` +
          `<p class="sub">${esc(c.name[lang])} · ${t('tier')} ${formatNumber(block.tier)} · ${t('freeSeats', { n: formatNumber(free) })}</p>` +
          `<ul class="key">${key(c.color, t('available'))}${key('#5b677a', t('sold'))}${key('#19cdb8', t('inBasket'))}${key('#fb7185', t('yours'))}</ul>` +
          partyControl() +
          `<div class="actions">` +
          `<button type="button" class="btn primary" data-action="best-seat" ${free === 0 ? 'disabled' : ''}>${bestLabel()}</button>` +
          `</div>`,
      );
      return;
    }

    const { group } = state;
    const block = blockOf(state.seat);
    const c = categoryById(block.category);
    const score = scoreOf(state.seat);
    const inBasket = group.every((s) => state.basket.includes(s));
    const free = group.every((s) => status[s] === SEAT_FREE);
    const totals = basketTotals(group.map((s) => ({ price: priceOf(s) })), fee);
    swap(
      el,
      `<div class="card-head"><h2>${groupPlace(group)}</h2>` +
        `<p class="score" role="img" aria-label="${t('viewScore')}: ${score}/100"><span>${t('viewScore')}</span> <b>${formatNumber(score)}<small>/${formatNumber(100)}</small></b></p></div>` +
        `<p class="sub"><i class="dot" style="background:${c.color}"></i>${blockName(block)} · ${esc(c.name[lang])} · ${seatStateLabel(state.seat)}</p>` +
        `<i class="bar" aria-hidden="true"><i style="inline-size:${score}%"></i></i>` +
        `<div class="buy"><p><b class="price">${money(totals.total)}</b><small>${t('feeIncluded', { fee: money(totals.fees) })}</small></p>` +
        (free
          ? `<button type="button" class="btn ${inBasket ? 'ghost' : 'primary'}" data-action="toggle-seat">${t(inBasket ? 'removeFromBasket' : 'addToBasket')}</button>`
          : '') +
        `</div>` +
        // Neighbours are browsed as one place; scattered seats one view at a time.
        (isRun(group)
          ? `<div class="actions even">` +
            `<button type="button" class="btn ghost" data-action="next-seat">${t(group.length > 1 ? 'nextGroup' : 'nextSeat')}</button>` +
            `<button type="button" class="btn ghost" data-action="next-row">${t('nextRow')}</button>` +
            `</div>`
          : `<div class="views"><span id="viewsLabel">${t('viewFrom')}</span><ul class="picks" aria-labelledby="viewsLabel">` +
            group
              .map(
                (s) =>
                  `<li><button type="button" class="pick" data-action="view-from" data-seat="${s}" aria-pressed="${s === state.seat}">${(isSpread(group) ? seatName : placeOf)(s)}</button></li>`,
              )
              .join('') +
            `</ul></div>`),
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
    const el = $('drawer');
    el.hidden = !state.drawerOpen;
    $('basketBtn').setAttribute('aria-expanded', String(state.drawerOpen));
    if (!state.drawerOpen) {
      el.innerHTML = '';
      return;
    }
    const totals = basketTotals(state.basket.map((s) => ({ price: priceOf(s) })), fee);
    const items = state.basket
      .map(
        (s) =>
          `<li><button type="button" class="item" data-action="view-seat" data-seat="${s}">` +
          `<i class="dot" style="background:${categoryById(blockOf(s).category).color}"></i>` +
          `<span>${seatName(s)}</span><b>${money(seatTotal(priceOf(s), fee))}</b></button>` +
          `<button type="button" class="btn ghost small" data-action="remove-seat" data-seat="${s}" aria-label="${t('remove')}: ${seatName(s)}">${t('remove')}</button></li>`,
      )
      .join('');
    el.innerHTML =
      `<div class="drawer-head"><h2>${t('basket')}</h2>` +
      `<button type="button" class="btn ghost small" data-action="toggle-drawer">${t('close')}</button></div>` +
      (state.basket.length === 0
        ? `<p class="empty">${t('basketEmpty')}</p>`
        : `<ul class="items">${items}</ul>` +
          `<dl class="rows">` +
          `<div><dt>${t('subtotal')}</dt><dd>${money(totals.subtotal)}</dd></div>` +
          `<div><dt>${t('serviceFee')}</dt><dd>${money(totals.fees)}</dd></div>` +
          `<div class="strong"><dt>${t('total')}</dt><dd>${money(totals.total)}</dd></div>` +
          `</dl>` +
          `<button type="button" class="btn primary block" data-action="checkout">${t('checkout')}</button>`) +
      `<p class="note">${t('basketLimit', { n: formatNumber(venue.maxSeatsPerOrder) })}</p>`;
  }

  // -------------------------------------------------------------- minimap

  function buildMinimap(): void {
    const svg = $('minimap') as unknown as SVGSVGElement;
    const { a, b } = venue.bowl;
    const outer = Math.max(...layout.blocks.map((bl) => bl.outerOffset)) + 3;
    svg.setAttribute('viewBox', `${-(a + outer)} ${-(b + outer)} ${2 * (a + outer)} ${2 * (b + outer)}`);
    const steps = 6;
    const parts: string[] = [
      `<rect x="-52.5" y="-34" width="105" height="68" rx="2" class="map-pitch"/>`,
      `<line x1="0" y1="-34" x2="0" y2="34" class="map-line"/><circle r="9.15" class="map-line"/>`,
    ];
    for (const block of layout.blocks) {
      const pts: string[] = [];
      const pad = (block.t1 - block.t0) * 0.06;
      for (let i = 0; i <= steps; i++) {
        const p = ellipsePoint(a + block.innerOffset, b + block.innerOffset, block.t0 + pad + ((block.t1 - block.t0 - 2 * pad) * i) / steps);
        pts.push(`${p.x.toFixed(1)},${p.z.toFixed(1)}`);
      }
      for (let i = steps; i >= 0; i--) {
        const p = ellipsePoint(a + block.outerOffset, b + block.outerOffset, block.t0 + pad + ((block.t1 - block.t0 - 2 * pad) * i) / steps);
        pts.push(`${p.x.toFixed(1)},${p.z.toFixed(1)}`);
      }
      parts.push(
        `<polygon points="${pts.join(' ')}" class="map-block" data-action="map-block" data-block="${block.index}" ` +
          `data-category="${block.category}" tabindex="0" role="button" fill="${categoryById(block.category).color}"><title></title></polygon>`,
      );
    }
    svg.innerHTML = parts.join('');
    renderMinimapState();
  }

  function renderMinimapState(): void {
    document.querySelectorAll<SVGPolygonElement>('.map-block').forEach((el) => {
      const index = Number(el.dataset.block);
      const block = layout.blocks[index];
      el.classList.toggle('active', index === state.block);
      el.classList.toggle('dim', !state.filter.has(block.category));
      const label = blockName(block);
      el.setAttribute('aria-label', label);
      const title = el.querySelector('title');
      if (title) title.textContent = label;
    });
  }

  // ------------------------------------------------------------- checkout

  const dialog = $<HTMLDialogElement>('dialog');

  function openCheckout(): void {
    if (state.basket.length === 0) return;
    const totals = basketTotals(state.basket.map((s) => ({ price: priceOf(s) })), fee);
    const methods: [string, string][] = [
      ['card', t('payCard')],
      ['wallet', t('payWallet')],
      ['transfer', t('payTransfer')],
    ];
    openDialog(
      `<h2 id="dialogTitle">${t('checkout')}</h2>` +
      `<p class="demo">${t('demoNotice')}</p>` +
      `<ul class="items plain">${state.basket
        .map((s) => `<li><span>${seatName(s)}</span><b>${money(seatTotal(priceOf(s), fee))}</b></li>`)
        .join('')}</ul>` +
      `<dl class="rows">` +
      `<div><dt>${t('subtotal')}</dt><dd>${money(totals.subtotal)}</dd></div>` +
      `<div><dt>${t('serviceFee')}</dt><dd>${money(totals.fees)}</dd></div>` +
      `<div class="strong"><dt>${t('total')}</dt><dd>${money(totals.total)}</dd></div>` +
      `</dl>` +
      `<fieldset class="methods"><legend>${t('paymentMethod')}</legend>${methods
        .map(
          ([id, label]) =>
            `<label><input type="radio" name="payment" value="${id}" ${state.payment === id ? 'checked' : ''}/> ${label}</label>`,
        )
        .join('')}</fieldset>` +
      `<div class="actions">` +
      `<button type="button" class="btn primary" data-action="confirm">${t('confirmBooking')}</button>` +
      `<button type="button" class="btn ghost" data-action="close-dialog">${t('cancel')}</button>` +
      `</div>`,
    );
  }

  function ticketItem(booking: Booking, seat: number): string {
    const id = seatId(layout, seat);
    const { home, away, kickoff } = venue.fixture;
    return (
      `<li class="ticket">${ticketPattern(`${booking.reference}:${id}`, t('ticketCode', { id }))}` +
      `<div><small>${t('demoTicket')}</small><b>${seatName(seat)}</b>` +
      `<span>${esc(home.name[getLang()])} ${t('vs')} ${esc(away.name[getLang()])}</span>` +
      `<span>${formatDateTime(kickoff)}</span>` +
      `<button type="button" class="crumb" data-action="view-booked" data-seat="${seat}">${t('seeView')}</button></div></li>`
    );
  }

  function openDialog(html: string): void {
    dialog.innerHTML = html;
    dialog.setAttribute('aria-labelledby', 'dialogTitle');
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }

  function showConfirmation(booking: Booking, seats: number[]): void {
    openDialog(
      `<h2 id="dialogTitle">${t('bookingConfirmed')}</h2>` +
        `<p class="ref">${t('reference')}: <b dir="ltr">${esc(booking.reference)}</b></p>` +
        `<p class="demo">${t('demoNotice')}</p>` +
        `<ul class="tickets">${seats.map((s) => ticketItem(booking, s)).join('')}</ul>` +
        `<div class="actions"><button type="button" class="btn primary" data-action="close-dialog">${t('done')}</button></div>`,
    );
  }

  async function openBookings(): Promise<void> {
    const bookings = (await repo.list()).slice().reverse();
    const sections = bookings.map((booking) => {
      const seats = booking.seatIds.map((id) => findSeatIndex(layout, id)).filter((i) => i >= 0);
      return (
        `<section class="booking"><p class="ref">${t('reference')}: <b dir="ltr">${esc(booking.reference)}</b></p>` +
        `<p class="sub">${t('bookedOn', { date: formatDateTime(booking.createdAt) })}</p>` +
        `<ul class="tickets">${seats.map((s) => ticketItem(booking, s)).join('')}</ul></section>`
      );
    });
    openDialog(
      `<h2 id="dialogTitle">${t('myBookings')}</h2>` +
        (bookings.length === 0
          ? `<p class="empty">${t('bookingsEmpty')}</p>`
          : `<p class="demo">${t('demoNotice')}</p>${sections.join('')}`) +
        `<div class="actions"><button type="button" class="btn primary" data-action="close-dialog">${t('close')}</button>` +
        (bookings.length === 0
          ? ''
          : `<button type="button" class="btn ghost" data-action="reset">${t('reset')}</button>`) +
        `</div>`,
    );
  }

  async function confirmBooking(button: HTMLButtonElement): Promise<void> {
    const seats = [...state.basket];
    if (seats.length === 0) return;
    button.disabled = true;
    try {
      const booking = await repo.book(seats.map((s) => seatId(layout, s)));
      for (const s of seats) status[s] = SEAT_MINE;
      state.basket = [];
      state.drawerOpen = false;
      syncBasket();
      showConfirmation(booking, seats);
    } catch (err) {
      if (err instanceof SeatUnavailableError) {
        const taken = new Set(err.seatIds);
        state.basket = state.basket.filter((s) => !taken.has(seatId(layout, s)));
        for (const id of taken) {
          const i = findSeatIndex(layout, id);
          if (i >= 0) status[i] = SEAT_MINE;
        }
        syncBasket();
        dialog.close();
        toast(t('seatsTaken'));
      } else {
        button.disabled = false;
        toast(t('bookingFailed'));
      }
    }
  }

  async function resetBookings(): Promise<void> {
    if (!window.confirm(t('resetConfirm'))) return;
    await repo.reset();
    for (let i = 0; i < status.length; i++) if (status[i] === SEAT_MINE) status[i] = SEAT_FREE;
    scene.repaint();
    renderCard();
    dialog.close();
    toast(t('resetDone'));
  }

  // --------------------------------------------------------------- events

  function handle(action: string, el: HTMLElement): void {
    switch (action) {
      case 'lang': {
        const next: Lang = getLang() === 'ar' ? 'en' : 'ar';
        setLang(next);
        renderAll();
        scene.labelRows();
        break;
      }
      case 'toggle-drawer':
        state.drawerOpen = !state.drawerOpen;
        renderDrawer();
        break;
      case 'rotate':
        if (state.mode !== 'stadium') enterStadium();
        scene.setAutoRotate(!state.autoRotate);
        break;
      case 'tour':
        setMode('stadium', -1, []);
        scene.startTour();
        break;
      case 'bookings':
        void openBookings();
        break;
      case 'party':
        state.party = Math.min(venue.maxSeatsPerOrder, Math.max(1, state.party + Number(el.dataset.step)));
        renderFinder();
        renderCard();
        break;
      case 'best-overall':
        offer(bestRun(layout, isFree, layout.blocks.filter((b) => state.filter.has(b.category)), state.party, scoreOf));
        break;
      case 'reset':
        void resetBookings();
        break;
      case 'filter': {
        const id = Number(el.dataset.id);
        if (state.filter.has(id)) state.filter.delete(id);
        else state.filter.add(id);
        scene.setFilter(state.filter);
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
        toggleBasket(state.group);
        break;
      case 'next-seat':
        offer(nextRun(layout, isFree, state.group[state.group.length - 1], state.group.length), state.group.length);
        break;
      case 'next-row':
        offer(runInNextRow(layout, isFree, state.seat, state.group.length), state.group.length);
        break;
      case 'view-booked':
        dialog.close();
        enterSeats([Number(el.dataset.seat)]);
        break;
      case 'view-seat':
        state.drawerOpen = false;
        renderDrawer();
        enterSeats([Number(el.dataset.seat)]);
        break;
      case 'remove-seat':
        toggleBasket([Number(el.dataset.seat)]);
        break;
      case 'checkout':
        openCheckout();
        break;
      case 'confirm':
        void confirmBooking(el as HTMLButtonElement);
        break;
      case 'close-dialog':
        dialog.close();
        break;
    }
  }

  function renderAll(): void {
    renderStatic();
    renderCrumbs();
    renderCard();
    renderDrawer();
    renderMinimapState();
    $('hint').textContent = hintFor(state.mode);
    if (dialog.open) dialog.close();
  }

  buildMinimap();
  renderAll();
  $('sceneStatus').textContent = t('loading');
  document.body.dataset.scene = 'loading';

  try {
    const { StadiumScene: Scene } = await sceneModule;
    scene = new Scene($('scene'), layout, venue, status, {
      onBlockHover: (b, x, y) => showTooltip(b === null ? null : blockTooltip(layout.blocks[b]), x, y),
      onBlockPick: (b) => enterBlock(b, pending()),
      onSeatHover: (s, x, y) => showTooltip(s === null ? null : seatTooltip(s), x, y),
      onSeatPick: (s) => pickSeat(s),
      onSeatApproach: (s) => enterBlock(layout.seatBlock[s], pending(), s),
      rowLabel: (row) => `${t('row')} ${formatNumber(row)}`,
      onAutoRotateChange: (on) => {
        state.autoRotate = on;
        renderTools();
      },
    });
    await scene.ready;
  } catch {
    document.body.dataset.scene = 'failed';
    $('sceneStatus').innerHTML =
      `<p>${t('loadFailed')}</p><button type="button" class="btn primary" id="retryBtn">${t('retry')}</button>`;
    $('retryBtn').addEventListener('click', () => window.location.reload());
    return;
  }
  document.body.dataset.scene = 'ready';
  $('sceneStatus').textContent = '';
  if (state.basket.length > 0) scene.setBasket(new Set(state.basket));
  scene.setAutoRotate(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  syncInsets();
  const observer = new ResizeObserver(() => syncInsets());
  for (const id of ['topbar', 'legendPanel', 'card']) observer.observe($(id));

  steps.start();
  window.addEventListener('popstate', (e) => steps.popped(e.state));

  document.addEventListener('click', (e) => {
    const el = (e.target as Element).closest<HTMLElement>('[data-action]');
    if (el?.dataset.action) handle(el.dataset.action, el);
  });

  document.addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement;
    if (input.name === 'payment') state.payment = input.value;
  });

  document.addEventListener('keydown', (e) => {
    const target = e.target as HTMLElement;
    if ((e.key === 'Enter' || e.key === ' ') && target.classList?.contains('map-block')) {
      e.preventDefault();
      handle('map-block', target);
    } else if (e.key === 'Escape' && !dialog.open) back();
  });
}
