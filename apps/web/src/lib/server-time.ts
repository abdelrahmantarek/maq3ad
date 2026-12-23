/**
 * The server is the clock. Every API answer that carries `serverTime` corrects the offset
 * kept here (the API client does it by itself), and every countdown reads `serverNow()`.
 */
type Sample = { offset: number; roundTrip: number; at: number };
let sample: Sample | null = null;

const maxSampleAge = 5 * 60_000;

/**
 * Learns the difference between the two clocks from one answer. `startedAt` and `endedAt`
 * are device times around the request; the server read its clock somewhere in between, so
 * a quicker answer is a better measurement and is not replaced by a slower one for a while.
 */
export function syncClock(serverTime: string, startedAt: number, endedAt: number): void {
  const server = Date.parse(serverTime);
  if (Number.isNaN(server)) return;
  const roundTrip = Math.max(0, endedAt - startedAt);
  const stale = sample === null || endedAt - sample.at > maxSampleAge || endedAt < sample.at;
  if (!stale && sample !== null && roundTrip > sample.roundTrip) return;
  sample = { offset: server - (startedAt + endedAt) / 2, roundTrip, at: endedAt };
}

/** Milliseconds since the epoch on the server's clock. Never call it while rendering. */
export function serverNow(): number {
  return Date.now() + (sample?.offset ?? 0);
}

/** For tests. */
export function resetClock(): void {
  sample = null;
}
