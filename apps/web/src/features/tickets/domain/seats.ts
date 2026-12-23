import type { Locale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { fill } from "@/lib/text";

/** Block names are mostly numbers and then follow the language's digits; "A3" stays. */
export function blockText(block: string, locale: Locale): string {
  return /^\d+$/.test(block) ? formatNumber(Number(block), locale).replace(/[\u066c,]/g, "") : block;
}

/** "Block 107, row 3, seat 12" */
export function seatText(
  template: string,
  seat: { block: string; row: number; number: number },
  locale: Locale,
): string {
  return fill(template, {
    block: blockText(seat.block, locale),
    row: formatNumber(seat.row, locale),
    number: formatNumber(seat.number, locale),
  });
}
