import type { MatchSummary, SalesStatus } from "../api/types";

/** A match lasts 120 minutes as far as the site is concerned. */
export const matchMs = 120 * 60_000;

type Times = Pick<MatchSummary, "salesStatus" | "kickoffAt" | "salesCloseAt">;

/**
 * The state of the sale at a moment. Pages are prerendered, so what the server said may be a
 * little old; time alone can only close a sale or end a match, never open one.
 */
export function statusAt(match: Times, nowMs: number | null): SalesStatus {
  const { salesStatus } = match;
  if (nowMs === null || salesStatus === "cancelled" || salesStatus === "finished") return salesStatus;
  if (nowMs >= Date.parse(match.kickoffAt) + matchMs) return "finished";
  if (nowMs >= Date.parse(match.salesCloseAt)) return "closed";
  return salesStatus;
}

/** Whether seats bought at this moment could still be cancelled. */
export const canStillCancel = (cancelDeadlineAt: string, nowMs: number) => nowMs < Date.parse(cancelDeadlineAt);
