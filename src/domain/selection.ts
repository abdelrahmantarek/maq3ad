/** Why a seat could not join the seats selected so far. */
export type Refusal = 'full' | 'apart';

/**
 * Adds one seat to the seats selected so far, or takes it out again.
 *
 * `open` tells whether a seat can still be booked. One that cannot, such as a
 * seat already in the basket, is selected on its own or not at all. `room` is
 * how many seats the order can still take. Seats come back in seating order.
 */
export function toggleSeat(
  selected: readonly number[],
  seat: number,
  open: (seat: number) => boolean,
  room: number,
): number[] | Refusal {
  if (selected.includes(seat)) return selected.filter((s) => s !== seat);
  const kept = selected.filter(open);
  if (!open(seat)) return kept.length > 0 ? 'apart' : [seat];
  if (kept.length >= room) return 'full';
  return [...kept, seat].sort((a, b) => a - b);
}
