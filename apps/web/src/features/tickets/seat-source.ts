import { HoldRefused, type SeatSource } from "@maq3ad/seatmap/core";
import { matchesApi, type StadiumLayout } from "@/features/matches/api";
import { isApiError } from "@/lib/api";
import { ensureSession } from "@/lib/session-store";
import { ticketsApi } from "./api";

/** Lets the seat map and the seat list reach the API. `word` puts a refusal into words. */
export function seatSource(matchId: string, word: (error: unknown) => string): SeatSource {
  let last: { etag: string | null; revision: number } | null = null;
  return {
    async seats(has, signal) {
      // An answer that was interrupted half way must be asked for again in full.
      const etag = last && last.revision === has ? last.etag : null;
      const answer = await matchesApi.getSeats(matchId, etag, signal);
      if (!answer) return null;
      last = { etag: answer.etag, revision: answer.data.revision };
      return answer.data;
    },
    currentHold: (signal) => ticketsApi.getHold(matchId, signal),
    async hold(seats) {
      try {
        if (seats.length === 0) {
          await ticketsApi.deleteHold(matchId);
          return null;
        }
        // The visitor gets a session with their first seat, not by looking around.
        await ensureSession();
        return await ticketsApi.putHold(matchId, seats);
      } catch (error) {
        const lost = isApiError(error, "seats_unavailable") ? error.params?.seats : undefined;
        throw new HoldRefused(word(error), Array.isArray(lost) ? (lost as number[]) : []);
      }
    },
  };
}

const layouts = new Map<string, Promise<StadiumLayout>>();

/** A layout is large and one version of it never changes. Matches in one stadium can differ in version. */
export function stadiumLayout(slug: string, version: string): Promise<StadiumLayout> {
  const key = `${slug}@${version}`;
  let layout = layouts.get(key);
  if (!layout) {
    layout = matchesApi.getLayout(slug, version);
    layouts.set(key, layout);
    layout.catch(() => layouts.delete(key));
  }
  return layout;
}
