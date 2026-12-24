import type { I18n } from '../i18n';

/** The parts of the picker that its code fills in, moves or measures. */
export type PartName =
  | 'stage' | 'scene' | 'status' | 'chips' | 'crumbsNav' | 'exit' | 'backBtn' | 'backLabel' | 'crumbs' | 'corner'
  | 'besideLeft' | 'besideRight' | 'tooltip' | 'toast' | 'hint'
  | 'side' | 'rail' | 'tip' | 'viewBtn' | 'moreBtn'
  | 'matchPanel' | 'about' | 'fixture' | 'homeDot' | 'homeName' | 'vs' | 'awayDot' | 'awayName' | 'meta'
  | 'legendPanel' | 'legendTitle' | 'legend' | 'finder' | 'legendHint'
  | 'dock' | 'card' | 'keep' | 'basketBtn' | 'basketLabel' | 'basketCount' | 'keepTotal' | 'keepSeats' | 'slot' | 'keepGo'
  | 'basketPanel' | 'drawer'
  | 'minimapPanel' | 'minimapTitle' | 'minimap' | 'tools' | 'key'
  | 'moreSheet' | 'moreTitle' | 'moreBody' | 'basketSheet' | 'basketTitle' | 'basketBody';

export type Part = <T extends HTMLElement = HTMLElement>(name: PartName) => T;

const icon = (path: string, flips = false) =>
  `<svg class="sm-icon${flips ? ' sm-flips' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}" /></svg>`;

export const ICONS = {
  back: icon('M20 12H5M11 5l-7 7 7 7', true),
  close: icon('M6 6l12 12M18 6L6 18'),
  remove: icon('M7 7l10 10M17 7L7 17'),
  ticket: icon('M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4zM14 6v2.5M14 10.8v2.4M14 15.5V18'),
  eye: icon('M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z'),
  more: icon('M5 12h.01M12 12h.01M19 12h.01').replace('sm-icon', 'sm-icon sm-dots'),
  left: icon('M14.5 5.5L8 12l6.5 6.5'),
  right: icon('M9.5 5.5L16 12l-6.5 6.5'),
  up: icon('M12 19V5.5M6 11l6-6 6 6'),
  turn: icon('M20 11a8 8 0 0 0-14.3-4M5 3v4.5h4.5M4 13a8 8 0 0 0 14.3 4M19 21v-4.5h-4.5'),
  lap: icon('M12 7.5c5 0 9 1.9 9 4.3s-4 4.3-9 4.3c-1 0-1.9-.1-2.8-.2M12 7.5c-5 0-9 1.9-9 4.3 0 1.3 1.2 2.5 3 3.3M11.5 12.5l-3 3.3 3.3 3'),
};

let mounted = 0;

/** Builds the picker's empty panels. Everything about them lives under this one element. */
export function buildRoot(i18n: I18n): { root: HTMLElement; part: Part } {
  const id = `sm${++mounted}`;
  const root = document.createElement('div');
  root.className = 'sm';
  root.lang = i18n.lang;
  root.dir = i18n.dir;
  root.dataset.mode = 'stadium';
  const round = (part: PartName, action: string, sign: string) =>
    `<button class="sm-round" type="button" data-part="${part}" data-action="${action}" hidden>${sign}</button>`;
  const sheet = (part: PartName, title: PartName, body: PartName, name: string) =>
    `<dialog class="sm-sheet" data-part="${part}" aria-labelledby="${id}-${name}">
      <div class="sm-sheet-box">
        <i class="sm-handle" aria-hidden="true"></i>
        <header><h2 id="${id}-${name}" data-part="${title}"></h2>
          <button class="sm-round sm-quiet" type="button" data-action="close-sheet">${ICONS.close}</button></header>
        <div class="sm-sheet-body" data-part="${body}"></div>
      </div>
    </dialog>`;
  root.innerHTML = `
    <div class="sm-stage" data-part="stage">
      <div class="sm-scene" data-part="scene" role="img"></div>
      <div class="sm-status" data-part="status" role="status"></div>
      <div class="sm-over">
        <div class="sm-chips" data-part="chips"><ul class="sm-legend" data-part="legend"></ul></div>
        <nav class="sm-crumbs sm-panel" data-part="crumbsNav">
          <button class="sm-round sm-quiet" type="button" data-part="exit" data-action="exit" hidden>${ICONS.back}</button>
          <button class="sm-btn sm-ghost sm-back" type="button" data-part="backBtn" data-action="back">${ICONS.back}<span data-part="backLabel"></span></button>
          <ol data-part="crumbs"></ol>
        </nav>
        <div class="sm-corner" data-part="corner">
          <section class="sm-minimap sm-panel" data-part="minimapPanel" aria-labelledby="${id}-map">
            <h2 id="${id}-map" data-part="minimapTitle"></h2>
            <svg data-part="minimap" dir="ltr"></svg>
          </section>
        </div>
        ${round('besideLeft', 'beside-left', ICONS.left)}
        ${round('besideRight', 'beside-right', ICONS.right)}
        <div class="sm-tooltip" data-part="tooltip" hidden></div>
        <div class="sm-toast" data-part="toast" role="alert" hidden></div>
        <p class="sm-said" data-part="hint" role="status" aria-live="polite"></p>
      </div>
    </div>
    <div class="sm-side" data-part="side">
      <div class="sm-rail" data-part="rail">
        <p class="sm-tip" data-part="tip" hidden></p>
        ${round('viewBtn', 'best-seat', ICONS.eye)}
        ${round('moreBtn', 'more', ICONS.more)}
      </div>
      <section class="sm-match sm-panel" data-part="matchPanel">
        <div class="sm-about" data-part="about"></div>
        <div class="sm-fixture" data-part="fixture">
          <div class="sm-teams">
            <span class="sm-team"><i class="sm-dot" data-part="homeDot"></i><b data-part="homeName"></b></span>
            <span class="sm-vs" data-part="vs"></span>
            <span class="sm-team"><i class="sm-dot" data-part="awayDot"></i><b data-part="awayName"></b></span>
          </div>
          <p class="sm-meta" data-part="meta"></p>
        </div>
      </section>
      <section class="sm-legend-panel sm-panel" data-part="legendPanel" aria-labelledby="${id}-legend">
        <h2 id="${id}-legend" data-part="legendTitle"></h2>
        <div class="sm-finder" data-part="finder"></div>
        <p class="sm-note" data-part="legendHint"></p>
      </section>
      <section class="sm-dock sm-panel" data-part="dock">
        <div class="sm-card" data-part="card"></div>
        <div class="sm-keep" data-part="keep" hidden>
          <button class="sm-keep-open" type="button" data-part="basketBtn" data-action="toggle-drawer" aria-expanded="false">
            <span class="sm-badge" data-part="basketCount">0</span><span data-part="basketLabel"></span><b class="sm-price" data-part="keepTotal"></b>
          </button>
          <p class="sm-keep-more"><span class="sm-slot" data-part="slot"></span><span class="sm-cut" data-part="keepSeats"></span></p>
          <button class="sm-btn sm-primary" type="button" data-part="keepGo" data-action="checkout"></button>
        </div>
      </section>
      <section class="sm-basket sm-panel" data-part="basketPanel">
        <div class="sm-drawer" data-part="drawer"></div>
      </section>
    </div>
    ${sheet('moreSheet', 'moreTitle', 'moreBody', 'more')}
    ${sheet('basketSheet', 'basketTitle', 'basketBody', 'basket')}
    <div class="sm-tools" data-part="tools"></div>
    <ul class="sm-key" data-part="key"></ul>`;
  const parts = new Map([...root.querySelectorAll<HTMLElement>('[data-part]')].map((el) => [el.dataset.part, el]));
  const part = <T extends HTMLElement = HTMLElement>(name: PartName): T => {
    const el = parts.get(name);
    if (!el) throw new Error(`Missing part ${name}`);
    return el as T;
  };
  return { root, part };
}
