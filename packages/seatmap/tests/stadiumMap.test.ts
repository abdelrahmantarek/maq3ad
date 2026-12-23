import { describe, expect, it } from 'vitest';
import stored from '../layouts/grand-oasis.json';
import type { StadiumLayout } from '../src/domain/layoutExport';
import { stadiumMap } from '../src/domain/stadiumMap';

describe('the stadium from above', () => {
  const file = stored as unknown as StadiumLayout;
  const map = stadiumMap(file);

  it('has every block, inside the picture', () => {
    expect(map.blocks.map((block) => block.label)).toEqual(file.blocks.map((block) => block.label));
    const [x, y, width, height] = map.viewBox.split(' ').map(Number);
    for (const { points } of map.blocks) {
      for (const point of points.split(' ')) {
        const [px, py] = point.split(',').map(Number);
        expect(px).toBeGreaterThanOrEqual(x);
        expect(px).toBeLessThanOrEqual(x + width);
        expect(py).toBeGreaterThanOrEqual(y);
        expect(py).toBeLessThanOrEqual(y + height);
      }
    }
  });
});
