import type { I18n } from '../i18n';

/** The parts of the picker that its code fills in or measures. */
export type PartName =
  | 'scene' | 'status' | 'topbar' | 'exit' | 'homeDot' | 'homeName' | 'vs' | 'awayDot' | 'awayName' | 'meta'
  | 'basketBtn' | 'basketLabel' | 'basketCount' | 'crumbsNav' | 'backBtn' | 'backLabel' | 'crumbs' | 'tools'
  | 'legendPanel' | 'legendTitle' | 'legend' | 'finder' | 'legendHint' | 'minimapTitle' | 'minimap' | 'card'
  | 'drawer' | 'hint' | 'tooltip' | 'toast' | 'slot';

export type Part = <T extends HTMLElement = HTMLElement>(name: PartName) => T;

const icon = (path: string) => `<svg class="sm-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}" /></svg>`;

export const ICONS = {
  back: icon('M20 12H5M11 5l-7 7 7 7'),
  close: icon('M6 6l12 12M18 6L6 18'),
  remove: icon('M7 7l10 10M17 7L7 17'),
  ticket: icon('M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4zM14 6v2.5M14 10.8v2.4M14 15.5V18'),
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
  root.innerHTML = `
    <div class="sm-scene" data-part="scene" role="img"></div>
    <div class="sm-status" data-part="status" role="status"></div>
    <div class="sm-ui">
      <header class="sm-topbar sm-panel" data-part="topbar">
        <button class="sm-btn sm-ghost sm-exit" type="button" data-part="exit" data-action="exit" hidden>${ICONS.close}</button>
        <div class="sm-fixture">
          <div class="sm-teams">
            <span class="sm-team"><i class="sm-dot" data-part="homeDot"></i><b data-part="homeName"></b></span>
            <span class="sm-vs" data-part="vs"></span>
            <span class="sm-team"><i class="sm-dot" data-part="awayDot"></i><b data-part="awayName"></b></span>
          </div>
          <p class="sm-meta" data-part="meta"></p>
        </div>
        <div class="sm-topbar-actions">
          <div class="sm-slot" data-part="slot"></div>
          <button class="sm-btn sm-primary" type="button" data-part="basketBtn" data-action="toggle-drawer" aria-expanded="false">
            ${ICONS.ticket}<span class="sm-wide-only" data-part="basketLabel"></span> <span class="sm-badge" data-part="basketCount">0</span>
          </button>
        </div>
      </header>
      <nav class="sm-crumbs sm-panel" data-part="crumbsNav">
        <button class="sm-btn sm-back" type="button" data-part="backBtn" data-action="back">${ICONS.back}<span data-part="backLabel"></span></button>
        <ol data-part="crumbs"></ol>
      </nav>
      <div class="sm-tools sm-panel" data-part="tools"></div>
      <section class="sm-legend sm-panel" data-part="legendPanel" aria-labelledby="${id}-legend">
        <h2 id="${id}-legend" data-part="legendTitle"></h2>
        <ul data-part="legend"></ul>
        <div class="sm-finder" data-part="finder"></div>
        <p class="sm-note" data-part="legendHint"></p>
      </section>
      <section class="sm-minimap sm-panel" aria-labelledby="${id}-map">
        <h2 id="${id}-map" data-part="minimapTitle"></h2>
        <svg data-part="minimap" dir="ltr"></svg>
      </section>
      <section class="sm-card sm-panel" data-part="card" hidden></section>
      <aside class="sm-drawer sm-panel" data-part="drawer" hidden></aside>
      <p class="sm-hint" data-part="hint" role="status" aria-live="polite"></p>
      <div class="sm-tooltip" data-part="tooltip" hidden></div>
      <div class="sm-toast" data-part="toast" role="alert" hidden></div>
    </div>`;
  const parts = new Map([...root.querySelectorAll<HTMLElement>('[data-part]')].map((el) => [el.dataset.part, el]));
  const part = <T extends HTMLElement = HTMLElement>(name: PartName): T => {
    const el = parts.get(name);
    if (!el) throw new Error(`Missing part ${name}`);
    return el as T;
  };
  return { root, part };
}
