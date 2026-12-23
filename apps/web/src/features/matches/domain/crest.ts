/** The ways a crest is divided between a team's two colours. */
export const crestPatterns = ["halves", "sash", "hoops", "chevron"] as const;
export type CrestPattern = (typeof crestPatterns)[number];

/** Always the same pattern for the same team. */
export function patternOf(slug: string): CrestPattern {
  let sum = 0;
  for (const char of slug) sum = (sum * 31 + char.charCodeAt(0)) >>> 0;
  return crestPatterns[sum % crestPatterns.length]!;
}

/** Whether light text reads better than dark text on a #rrggbb colour (WCAG luminance). */
export function needsLightText(color: string): boolean {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const value = parseInt(color.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  // The contrast with white and with black is equal at a luminance of 0.179.
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.179;
}
