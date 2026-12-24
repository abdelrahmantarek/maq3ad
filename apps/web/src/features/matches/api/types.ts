import type { StadiumLayout } from "@maq3ad/seatmap/core";

/* Types copied from docs/api-contract.md, sections 1 and 3. */
export type { StadiumLayout };

export type Localized = { ar: string; en: string };
export type Paged<T> = { items: T[]; total: number; page: number; pageSize: number };

export type Team = { id: string; slug: string; name: Localized; short: string; colors: [string, string] };
export type Competition = { id: string; slug: string; name: Localized };
export type StadiumRef = { id: string; slug: string; name: Localized; city: Localized; timeZone: string };
export type SalesStatus = "scheduled" | "onSale" | "soldOut" | "closed" | "finished" | "cancelled";

export type MatchSummary = {
  id: string;
  slug: string;
  competition: Competition;
  round: Localized | null;
  home: Team;
  away: Team;
  stadium: StadiumRef;
  kickoffAt: string;
  salesStatus: SalesStatus;
  salesOpenAt: string;
  salesCloseAt: string;
  /** Cheapest seat still available, fee included. */
  fromTotalMinor: number | null;
  /** Null unless on sale. */
  seatsLeft: number | null;
  currency: "SAR";
};

export type MatchCategory = {
  id: number;
  name: Localized;
  color: string;
  priceMinor: number;
  feeMinor: number;
  totalMinor: number;
  seatsLeft: number;
};

export type MatchPolicy = {
  maxSeatsPerCustomer: number;
  holdMinutes: number;
  paymentMinutes: number;
  cancelUntilHoursBefore: number;
  feeRatePercent: number;
  gatesOpenHoursBefore: number;
};

export type MatchDetail = MatchSummary & {
  categories: MatchCategory[];
  layoutKey: string;
  layoutVersion: string;
  seatCount: number;
  policy: MatchPolicy;
  cancelDeadlineAt: string;
  serverTime: string;
};

export type SeatMapState = {
  matchId: string;
  layoutVersion: string;
  seatCount: number;
  revision: number;
  taken: string;
  mine: { held: number[]; holdExpiresAt: string | null; booked: number[] };
  serverTime: string;
};

export type MatchQuery = {
  /** Calendar dates of the stadium. */
  from?: string;
  to?: string;
  teamId?: string;
  competitionId?: string;
  status?: SalesStatus;
  page?: number;
  pageSize?: number;
};

export type MatchesApi = {
  /** Ordered by kick-off. Past matches only when `from` asks for them. */
  listMatches(query?: MatchQuery): Promise<Paged<MatchSummary>>;
  getMatch(slug: string): Promise<MatchDetail>;
  listTeams(): Promise<Team[]>;
  listCompetitions(): Promise<Competition[]>;
  /** `version` is the match's `layoutVersion`: its seat numbers only mean something there. */
  getLayout(stadiumSlug: string, version: string): Promise<StadiumLayout>;
  /** `null` when nothing changed since the answer `etag` came with. */
  getSeats(
    matchId: string,
    etag: string | null,
    signal?: AbortSignal,
  ): Promise<{ data: SeatMapState; etag: string | null } | null>;
};
