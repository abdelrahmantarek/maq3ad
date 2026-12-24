/**
 * The colours of categories are data: whoever runs a match picks them, and many are too light
 * to be told from white. This finds the shade of one that can be read on the site's pale paper.
 */

/** Contrast a mark needs against what is around it. */
const MARK_CONTRAST = 3;

const channel = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = ([r, g, b]: number[]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);

function parse(color: string): number[] | null {
  const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(color)?.[1];
  if (!hex) return null;
  const wide = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
  return [0, 2, 4].map((i) => parseInt(wide.slice(i, i + 2), 16) / 255);
}

function toHsl([r, g, b]: number[]): [number, number, number] {
  const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)];
  const [l, d] = [(max + min) / 2, max - min];
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function fromHsl(h: number, s: number, l: number): number[] {
  const at = (n: number) => {
    const k = (n + h / 30) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [at(0), at(8), at(4)];
}

/** The same colour, or the lightest shade of it that stands out from white. Unknown notations are left alone. */
export function onLight(color: string): string {
  const rgb = parse(color);
  const limit = 1.05 / MARK_CONTRAST - 0.05;
  if (!rgb || luminance(rgb) <= limit) return color;
  const [h, s, l] = toHsl(rgb);
  // Dark yellow looks like mud: on its way down it turns to amber.
  const hue = h > 38 && h < 70 ? 38 + (h - 38) * 0.35 : h;
  let [low, high] = [0, l];
  for (let i = 0; i < 20; i++) {
    const middle = (low + high) / 2;
    if (luminance(fromHsl(hue, s, middle)) > limit) high = middle;
    else low = middle;
  }
  return `#${fromHsl(hue, s, low)
    .map((c) => Math.floor(c * 255).toString(16).padStart(2, '0'))
    .join('')}`;
}
