import type { SeatLine } from "../api/types";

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
