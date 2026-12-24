/**
 * A stadium to look at, without a match, prices or a basket: for whoever is designing it.
 * This entry brings the 3D code with it, so import it only when there is something to show.
 */
import { rebuildLayout, type StoredLayout } from './domain/layoutExport';
import { createI18n, type Lang } from './i18n';
import { palette } from './scene/palette';
import { StadiumScene } from './scene/StadiumScene';

export interface StadiumPreviewOptions {
  layout: StoredLayout;
  categories: readonly { id: number; color: string }[];
  lang: Lang;
  /** Whether to do without movement; what the visitor's system asks for unless told otherwise. */
  reducedMotion?: boolean;
  /** A block was chosen in the picture. Without this the camera sits down in it. */
  onBlockPick?(block: number): void;
}

export interface StadiumPreview {
  /** Shows the pitch as seen from the middle of a block. */
  sitIn(block: number): void;
  overview(): void;
  /** Gives the memory of the graphics card back: a page can only have a few of these. */
  dispose(): void;
}

/**
 * Fills an element that has a size of its own. Throws when the browser has no WebGL, and
 * `LayoutMismatchError` when the layout's seats don't follow from its shape.
 */
export function mountStadiumPreview(container: HTMLElement, options: StadiumPreviewOptions): StadiumPreview {
  const { categories, lang, reducedMotion, onBlockPick } = options;
  const layout = rebuildLayout(options.layout);
  const { t, number } = createI18n(lang, 'SAR', 'UTC');

  const host = document.createElement('div');
  host.setAttribute('role', 'img');
  host.setAttribute('aria-label', t('previewLabel'));
  Object.assign(host.style, { position: 'relative', width: '100%', height: '100%', overflow: 'hidden' });
  container.append(host);

  const sitIn = (index: number) => {
    const block = layout.blocks[index];
    if (!block) return;
    const { seatStart, count } = block.rows[block.rows.length >> 1];
    scene.flyToSeat(seatStart + (count >> 1));
  };
  const nobody = { short: '', colors: [palette.crowd.neutral[0], palette.crowd.neutral[1]] as [string, string] };
  let scene: StadiumScene;
  try {
    scene = new StadiumScene(
      host,
      layout,
      {
        shape: options.layout.shape,
        categories,
        home: nobody,
        away: nobody,
        font: getComputedStyle(container).fontFamily,
        reducedMotion,
      },
      new Uint8Array(layout.seatCount),
      {
        onBlockHover: () => undefined,
        onBlockPick: (block) => (onBlockPick ?? sitIn)(block),
        onSeatHover: () => undefined,
        onSeatPick: () => undefined,
        onSeatApproach: () => undefined,
        onCloseChange: () => undefined,
        onAutoRotateChange: () => undefined,
        rowLabel: (row) => `${t('row')} ${number(row)}`,
      },
    );
  } catch (error) {
    host.remove();
    throw error;
  }

  return {
    sitIn,
    overview: () => scene.flyToStadium(),
    dispose() {
      scene.dispose();
      host.remove();
    },
  };
}

export type { StadiumLayout, StadiumLayoutV1, StadiumLayoutV2 } from './core';
export { LayoutMismatchError } from './domain/layoutExport';
export type { Lang } from './i18n';
