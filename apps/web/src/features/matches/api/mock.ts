import { encodeSeats } from "@maq3ad/seatmap/core";
import { localDateOf } from "@/lib/format";
import { isoOf } from "../domain/zoned";
import { fixtures, stadium, teams } from "./mock-catalogue";
import {
  arrive,
  competitions,
  detailOf,
  fixtureBy,
  holdOf,
  isTaken,
  layoutBy,
  loadLayout,
  mockNow,
  ownedSeats,
  revisionOf,
  storedHold,
  summaryOf,
  writeHold,
  fail,
} from "./mock-world";
import type { MatchesApi } from "./types";

export const mockMatches: MatchesApi = {
  async listMatches({ from, to, teamId, competitionId, status, page = 1, pageSize = 20 } = {}) {
    await arrive("listMatches");
    const listed = fixtures.filter((item) => !item.unlisted);
    const size = Math.min(100, pageSize);
    const now = mockNow();
    const all = (await Promise.all(listed.map(async (item) => summaryOf(await loadLayout(item), item))))
      .filter((match) => {
        const date = localDateOf(match.kickoffAt, match.stadium.timeZone);
        const over = Date.parse(match.kickoffAt) + 120 * 60_000 <= now;
        return (
          (from ? date >= from : !over) &&
          (!to || date <= to) &&
          (!teamId || match.home.id === teamId || match.away.id === teamId) &&
          (!competitionId || match.competition.id === competitionId) &&
          (!status || match.salesStatus === status)
        );
      })
      .sort((a, b) => a.kickoffAt.localeCompare(b.kickoffAt));
    return { items: all.slice((page - 1) * size, page * size), total: all.length, page, pageSize: size };
  },

  async getMatch(slug) {
    await arrive("getMatch");
    const item = fixtureBy((match) => match.slug === slug);
    return detailOf(await loadLayout(item), item);
  },

  async listTeams() {
    return teams;
  },

  async listCompetitions() {
    return competitions;
  },

  async getLayout(stadiumSlug, version) {
    await arrive("getLayout");
    if (stadiumSlug !== stadium.slug) fail(404, "not_found");
    return layoutBy(version);
  },

  async getSeats(matchId, etag, signal) {
    await arrive("getSeats", signal);
    const item = fixtureBy((match) => match.id === matchId);
    const layout = await loadLayout(item);
    // A hold that ran out frees its seats, which is a change like any other.
    if (storedHold(matchId) && !holdOf(matchId)) writeHold(matchId, null);
    const revision = revisionOf(matchId);
    // Orders run out by themselves, so what the visitor owns is part of the state.
    const booked = ownedSeats(matchId);
    const current = `"${revision}-${booked.length}"`;
    if (etag === current) return null;
    const taken = isTaken(layout, item);
    const hold = holdOf(matchId);
    return {
      etag: current,
      data: {
        matchId,
        layoutVersion: layout.version,
        seatCount: layout.seatCount,
        revision,
        taken: encodeSeats((seat) => taken(seat) || booked.includes(seat), layout.seatCount),
        mine: { held: hold?.seats ?? [], holdExpiresAt: hold?.expiresAt ?? null, booked },
        serverTime: isoOf(mockNow()),
      },
    };
  },
};
