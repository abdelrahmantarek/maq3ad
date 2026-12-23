import type { Locale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { fill } from "@/lib/text";
import type { SeatLine } from "../api/types";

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

/** Seats of one block and row, in order: how a group reads best on a summary. */
export type SeatGroup = { key: string; block: string; row: number; categoryId: number; lines: SeatLine[] };

export function groupSeats(lines: readonly SeatLine[]): SeatGroup[] {
  const groups = new Map<string, SeatGroup>();
  for (const line of [...lines].sort((a, b) => a.seat - b.seat)) {
    const key = `${line.block}-${line.row}`;
    const group = groups.get(key);
    if (group) group.lines.push(line);
    else groups.set(key, { key, block: line.block, row: line.row, categoryId: line.categoryId, lines: [line] });
  }
  return [...groups.values()];
}
