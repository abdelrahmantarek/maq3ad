/** WCAG contrast of a #rrggbb colour with white. */
export function contrastWithWhite(color: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const value = parseInt(color.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

/** The one of a team's two colours that can be read on white: the first, unless it is too pale and the second is not. */
export function crestColor([first, second]: readonly [string, string]): string {
  const readable = 3;
  if (contrastWithWhite(first) >= readable) return first;
  return contrastWithWhite(second) > contrastWithWhite(first) ? second : first;
}
