import { api, apiConditional } from "@/lib/api";
import type { Competition, MatchDetail, MatchesApi, MatchSummary, Paged, SeatMapState, StadiumLayout, Team } from "./types";

const segment = encodeURIComponent;

export const httpMatches: MatchesApi = {
  listMatches(query = {}) {
    const params = new URLSearchParams();
    for (const [name, value] of Object.entries(query)) if (value !== undefined) params.set(name, String(value));
    const search = params.toString();
    return api<Paged<MatchSummary>>(`/matches${search ? `?${search}` : ""}`);
  },
  getMatch: (slug) => api<MatchDetail>(`/matches/${segment(slug)}`),
  listTeams: () => api<Team[]>("/teams"),
  listCompetitions: () => api<Competition[]>("/competitions"),
  getLayout: (stadiumSlug, version) =>
    api<StadiumLayout>(`/stadiums/${segment(stadiumSlug)}/layout?v=${segment(version)}`),
  getSeats: (matchId, etag, signal) =>
    // The browser's own cache would answer a 304 with the old body; the caller keeps the ETag.
    apiConditional<SeatMapState>(`/matches/${segment(matchId)}/seats`, { etag, signal, cache: "no-store" }),
};
