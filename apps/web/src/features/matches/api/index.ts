import { httpMatches } from "./http";
import type { MatchesApi } from "./types";

export type * from "./types";

/** Spelled out rather than `isMock`, so that a live build does not even contain the mock. */
const source = (): Promise<MatchesApi> =>
  process.env.NEXT_PUBLIC_API_MODE === "mock"
    ? import("./mock").then((m) => m.mockMatches)
    : Promise.resolve(httpMatches);

export const matchesApi: MatchesApi = {
  listMatches: async (...args) => (await source()).listMatches(...args),
  getMatch: async (...args) => (await source()).getMatch(...args),
  listTeams: async (...args) => (await source()).listTeams(...args),
  listCompetitions: async (...args) => (await source()).listCompetitions(...args),
  getLayout: async (...args) => (await source()).getLayout(...args),
  getSeats: async (...args) => (await source()).getSeats(...args),
};
