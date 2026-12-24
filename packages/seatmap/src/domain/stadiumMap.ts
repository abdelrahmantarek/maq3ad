import type { Block } from './layout';
import { rebuildLayout, type StoredLayout } from './layoutExport';
import { isBowl, PITCH, type StadiumShape } from './shape';

/** The stadium from above, in metres around the centre spot. */
export interface StadiumMap {
  viewBox: string;
  blocks: { index: number; label: string; category: number; points: string }[];
}

type MapBlock = Pick<Block, 'index' | 'label' | 'category' | 'at' | 'margin' | 'innerOffset' | 'outerOffset'>;

const SEGMENTS = 6;
/** Room around the stadium (m). */
const FRAME = 3;

function outline({ at, margin, innerOffset, outerOffset }: MapBlock, fixedGap: number | null): { x: number; z: number }[] {
  const side = (offset: number) => {
    const gap = fixedGap ?? margin(offset);
    return Array.from({ length: SEGMENTS + 1 }, (_, i) => at(offset, gap + ((1 - 2 * gap) * i) / SEGMENTS));
  };
  return [...side(innerOffset), ...side(outerOffset).reverse()];
}

/** The smallest frame around the blocks and the pitch. */
function frameAround(points: { x: number; z: number }[]): string {
  const [halfLength, halfWidth] = [PITCH.length / 2, PITCH.width / 2];
  let [left, right, top, bottom] = [-halfLength, halfLength, -halfWidth, halfWidth];
  for (const { x, z } of points) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, z);
    bottom = Math.max(bottom, z);
  }
  const rounded = [left - FRAME, top - FRAME, right - left + 2 * FRAME, bottom - top + 2 * FRAME].map((n) => Number(n.toFixed(1)));
  return rounded.join(' ');
}

export function mapOf(shape: StadiumShape, blocks: readonly MapBlock[]): StadiumMap {
  const bowl = isBowl(shape) ? shape.bowl : null;
  const outlines = blocks.map((block) => outline(block, bowl ? 0.06 : null));
  let viewBox: string;
  if (bowl) {
    const outer = Math.max(...blocks.map((block) => block.outerOffset)) + FRAME;
    viewBox = `${-(bowl.a + outer)} ${-(bowl.b + outer)} ${2 * (bowl.a + outer)} ${2 * (bowl.b + outer)}`;
  } else viewBox = frameAround(outlines.flat());
  return {
    viewBox,
    blocks: blocks.map(({ index, label, category }, i) => ({
      index,
      label,
      category,
      points: outlines[i].map(({ x, z }) => `${x.toFixed(1)},${z.toFixed(1)}`).join(' '),
    })),
  };
}

/** The same map for a page that has the stored stadium only. */
export const stadiumMap = (stored: StoredLayout): StadiumMap => mapOf(stored.shape, rebuildLayout(stored).blocks);
