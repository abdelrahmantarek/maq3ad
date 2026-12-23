import { ellipsePoint } from './geometry';
import type { Layout } from './layout';
import { rebuildLayout, type StadiumLayout } from './layoutExport';
import type { BowlShape } from './shape';

/** The stadium from above, in metres around the centre spot. */
export interface StadiumMap {
  viewBox: string;
  blocks: { index: number; label: string; category: number; points: string }[];
}

const SEGMENTS = 6;

export function mapOf({ bowl }: BowlShape, layout: Layout): StadiumMap {
  const { a, b } = bowl;
  const outer = Math.max(...layout.blocks.map((block) => block.outerOffset)) + 3;
  return {
    viewBox: `${-(a + outer)} ${-(b + outer)} ${2 * (a + outer)} ${2 * (b + outer)}`,
    blocks: layout.blocks.map((block) => {
      const points: string[] = [];
      const pad = (block.t1 - block.t0) * 0.06;
      const edge = (offset: number, i: number) => {
        const p = ellipsePoint(a + offset, b + offset, block.t0 + pad + ((block.t1 - block.t0 - 2 * pad) * i) / SEGMENTS);
        points.push(`${p.x.toFixed(1)},${p.z.toFixed(1)}`);
      };
      for (let i = 0; i <= SEGMENTS; i++) edge(block.innerOffset, i);
      for (let i = SEGMENTS; i >= 0; i--) edge(block.outerOffset, i);
      return { index: block.index, label: block.label, category: block.category, points: points.join(' ') };
    }),
  };
}

/** The same map for a page that has the stored stadium only. */
export function stadiumMap(stored: StadiumLayout): StadiumMap {
  return mapOf(stored.shape, rebuildLayout(stored));
}
