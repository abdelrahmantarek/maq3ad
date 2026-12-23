import type { StadiumLayout } from "../api/types";

type Block = StadiumLayout["blocks"][number];

/** Last item whose start is not after `seat`; both lists are in seat order. */
function lastBefore<T>(items: readonly T[], startOf: (item: T) => number, seat: number): T | undefined {
  let low = 0;
  let high = items.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (startOf(items[middle]!) <= seat) low = middle;
    else high = middle - 1;
  }
  return items[low];
}

export type SeatPlace = { block: Block; row: number; number: number };

/** The block, the row and the number on the back of seat `seat`; null when there is no such seat. */
export function placeOf(layout: StadiumLayout, seat: number): SeatPlace | null {
  if (!Number.isInteger(seat) || seat < 0 || seat >= layout.seatCount) return null;
  const block = lastBefore(layout.blocks, (item) => item.seatStart, seat);
  const row = block && lastBefore(block.rows, ([, start]) => start, seat);
  return block && row ? { block, row: row[0], number: seat - row[1] + 1 } : null;
}

/** Free seats of a run of seats, given 0 for every free seat. */
export function countFree(status: Uint8Array, start: number, count: number): number {
  let free = 0;
  for (let seat = start; seat < start + count; seat++) if (status[seat] === 0) free++;
  return free;
}
