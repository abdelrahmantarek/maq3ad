import { describe, expect, it } from 'vitest';
import { onLight } from '../src/colour';

const channel = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const contrastWithWhite = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16) / 255));
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
};

describe('colours on light paper', () => {
  it('darkens what is too pale just enough to be told from white', () => {
    for (const color of ['#f5c542', '#38bdf8', '#a78bfa', '#4ade80', '#ffffff', '#fde68a']) {
      const contrast = contrastWithWhite(onLight(color));
      expect(contrast).toBeGreaterThanOrEqual(3);
      expect(contrast).toBeLessThan(3.2);
    }
  });

  it('leaves dark colours and unknown notations alone', () => {
    expect(onLight('#0b5c57')).toBe('#0b5c57');
    expect(onLight('var(--mq-line)')).toBe('var(--mq-line)');
  });

  it('keeps categories apart', () => {
    const shades = ['#f5c542', '#38bdf8', '#a78bfa', '#4ade80'].map(onLight);
    expect(new Set(shades).size).toBe(4);
  });
});
