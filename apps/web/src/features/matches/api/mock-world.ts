import { ApiError, mockDelay, mockKeys, mockRead, mockWrite } from "@/lib/api";
import { localDateOf } from "@/lib/format";
import { syncClock } from "@/lib/server-time";
import { addDays, isoOf } from "../domain/zoned";
import {
  categoryNames,
  competitions,
  datesOf,
  fixtures,
  policy,
  stadiums,
  timeZone,
  type Fixture,
} from "./mock-catalogue";
import type { MatchCategory, MatchDetail, MatchSummary, SalesStatus, StadiumLayout } from "./types";

/**
 * What the pretend server knows, shared by the mocks of matches and tickets. It is kept in
 * the visitor's browser, so a reload finds the same season, holds and sold seats.
 */

const keys = {
  /** Day the season is counted from, so that matches stay where they are overnight. */
  anchor: "match-anchor",
  /** Milliseconds the pretend server is ahead of this computer. */
  shift: "match-clock",
  scenario: "match-scenario",
  holds: "match-holds",
  /** matchId -> seats other customers took during this visit. */
  taken: "match-taken",
  /** matchId -> what staff changed. */
  changes: "match-changes",
  revisions: "match-revisions",
} as const;

/** What the next calls should run into: localStorage["mq-mock:match-scenario"] = JSON. */
export type MatchScenario = {
  /** Someone else takes this many of the wanted seats just before the next hold. */
  takeNextHold?: number;
  /** The next call of each named operation never reaches the server. */
  dropNext?: string[];
  latencyMs?: number;
};

export type MockHold = { seats: number[]; expiresAt: string };
type Changes = { kickoffAt?: string; cancelled?: boolean };

const minute = 60_000;
const hour = 60 * minute;
/** After this long the season is laid out afresh, or it would run out of matches. */
const seasonDays = 7;

export const mockNow = () => Date.now() + mockRead<number>(keys.shift, 0);

export const fail = (status: number, code: string, params?: Record<string, unknown>): never => {
  throw new ApiError({ status, code, message: "", params });
};

export const scenario = () => mockRead<MatchScenario>(keys.scenario, {});
export const setScenario = (next: MatchScenario) => mockWrite(keys.scenario, next);

/** The live client learns the server's clock from its answers; this is the same lesson. */
function tellTime(): void {
  if (typeof window !== "undefined") syncClock(new Date(mockNow()).toISOString(), Date.now(), Date.now());
}

/** Waits like a network would, and plays a lost connection when the scenario asks for one. */
export async function arrive(operation: string, signal?: AbortSignal): Promise<void> {
  await mockDelay(scenario().latencyMs);
  signal?.throwIfAborted();
  tellTime();
  const current = scenario();
  if (!current.dropNext?.includes(operation)) return;
  setScenario({ ...current, dropNext: current.dropNext.filter((name) => name !== operation) });
  fail(0, "network_error");
}

export const signedIn = () => mockRead<unknown>(mockKeys.user, null) !== null;

export function requireUser(): void {
  if (!signedIn()) fail(401, "unauthenticated");
}

// ------------------------------------------------------------------- matches

function anchor(): string {
  const today = localDateOf(isoOf(Date.now()), timeZone);
  // Prerendering has no visitor to remember a day for.
  if (typeof window === "undefined") return today;
  const known = mockRead<string>(keys.anchor, "");
  if (known && known <= today && today < addDays(known, seasonDays)) return known;
  // Only a visitor with something to come back to needs it: looking around stores nothing.
  if (signedIn()) mockWrite(keys.anchor, today);
  return today;
}

const changesOf = (matchId: string) => mockRead<Record<string, Changes>>(keys.changes, {})[matchId] ?? {};

export function timesOf(item: Fixture) {
  const planned = datesOf(item, anchor());
  const kickoffAt = changesOf(item.id).kickoffAt ?? planned.kickoffAt;
  const start = Date.parse(kickoffAt);
  return {
    kickoffAt,
    salesOpenAt: planned.salesOpenAt,
    salesCloseAt: isoOf(start - hour),
    cancelDeadlineAt: isoOf(start - policy.cancelUntilHoursBefore * hour),
  };
}

export function fixtureBy(match: (item: Fixture) => boolean): Fixture {
  return fixtures.find(match) ?? fail(404, "not_found");
}

function salesStatusOf(item: Fixture, left: number): SalesStatus {
  const now = mockNow();
  const { kickoffAt, salesOpenAt, salesCloseAt } = timesOf(item);
  if (changesOf(item.id).cancelled) return "cancelled";
  if (now >= Date.parse(kickoffAt) + 120 * minute) return "finished";
  if (now >= Date.parse(salesCloseAt) || item.paused) return "closed";
  if (now < Date.parse(salesOpenAt)) return "scheduled";
  return left === 0 ? "soldOut" : "onSale";
}

/** Category 0 is closed in every match. */
const onSale = (item: Fixture, categoryId: number) => (item.prices[categoryId - 1] ?? 0) > 0;

export function pricesOf(item: Fixture, categoryId: number) {
  const priceMinor = item.prices[categoryId - 1] ?? 0;
  const feeMinor = Math.round((priceMinor * policy.feeRatePercent) / 100);
  return { priceMinor, feeMinor, totalMinor: priceMinor + feeMinor };
}

export function categoriesOf(layout: StadiumLayout, item: Fixture): MatchCategory[] {
  const left = seatsLeft(layout, item);
  return categoryNames
    .filter(({ id }) => onSale(item, id))
    .map(({ id, name, color }) => ({ id, name, color, ...pricesOf(item, id), seatsLeft: left.get(id) ?? 0 }));
}

export function summaryOf(layout: StadiumLayout, item: Fixture): MatchSummary {
  const categories = categoriesOf(layout, item);
  const left = categories.reduce((sum, category) => sum + category.seatsLeft, 0);
  const salesStatus = salesStatusOf(item, left);
  const available = categories.filter((category) => category.seatsLeft > 0).map((category) => category.totalMinor);
  const { kickoffAt, salesOpenAt, salesCloseAt } = timesOf(item);
  return {
    id: item.id,
    slug: item.slug,
    competition: item.competition,
    round: item.round,
    home: item.home,
    away: item.away,
    stadium: item.stadium,
    kickoffAt,
    salesStatus,
    salesOpenAt,
    salesCloseAt,
    fromTotalMinor: available.length > 0 ? Math.min(...available) : null,
    seatsLeft: salesStatus === "onSale" ? left : null,
    currency: "SAR",
  };
}

export function detailOf(layout: StadiumLayout, item: Fixture): MatchDetail {
  return {
    ...summaryOf(layout, item),
    categories: categoriesOf(layout, item),
    layoutKey: item.stadium.slug,
    layoutVersion: layout.version,
    seatCount: layout.seatCount,
    policy,
    cancelDeadlineAt: timesOf(item).cancelDeadlineAt,
    serverTime: isoOf(mockNow()),
  };
}

export { competitions };

// --------------------------------------------------------------------- seats

const shipped = new Map<string, Promise<StadiumLayout>>();
let next: Promise<StadiumLayout> | null = null;

/** The same files the server is seeded from. */
const files: Record<string, () => Promise<{ default: unknown }>> = {
  "grand-oasis": () => import("@maq3ad/seatmap/layouts/grand-oasis.json"),
  "blue-coral": () => import("@maq3ad/seatmap/layouts/blue-coral.json"),
  "white-sail": () => import("@maq3ad/seatmap/layouts/white-sail.json"),
};

function firstLayout(stadiumSlug: string): Promise<StadiumLayout> {
  const known = shipped.get(stadiumSlug);
  if (known) return known;
  const file = files[stadiumSlug] ?? fail(404, "not_found");
  const layout = file().then((m) => m.default as StadiumLayout);
  shipped.set(stadiumSlug, layout);
  return layout;
}

/** What staff would have saved over the one of the first stadium. */
const nextLayout = () =>
  (next ??= import("@maq3ad/seatmap/design").then(({ defaultDesign, draftLayout, planStadium, suggestUse }) => {
    const { shape, blocks } = planStadium({ ...defaultDesign("rectangle"), corners: "open" });
    const use = suggestUse(shape, categoryNames.length);
    return draftLayout(
      stadiums.oasis.slug,
      shape,
      blocks.map((block) => ({ ...block, ...(use.get(block.label) ?? { category: 0 }) })),
    );
  }));

/** The layout a match is sold with. */
export const loadLayout = (item: Fixture): Promise<StadiumLayout> =>
  item.rebuilt ? nextLayout() : firstLayout(item.stadium.slug);

export async function layoutBy(stadiumSlug: string, version: string): Promise<StadiumLayout> {
  const layouts = await Promise.all([
    firstLayout(stadiumSlug),
    ...(stadiumSlug === stadiums.oasis.slug ? [nextLayout()] : []),
  ]);
  return layouts.find((layout) => layout.version === version) ?? fail(404, "not_found");
}

function hash(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32;
}

type Sold = { seats: Uint8Array; left: Map<number, number> };
const soldBefore = new Map<string, Sold>();

/** Seats sold before the visitor came: groups of neighbours, more of them in popular blocks. */
function soldOf(layout: StadiumLayout, item: Fixture): Sold {
  const known = soldBefore.get(item.id);
  if (known) return known;
  const seed = fixtures.indexOf(item) + 1;
  const seats = new Uint8Array(layout.seatCount);
  const left = new Map<number, number>();
  for (const block of layout.blocks) {
    if (!onSale(item, block.category)) {
      seats.fill(1, block.seatStart, block.seatStart + block.seatCount);
      continue;
    }
    const share = item.sold === 0 || item.sold === 1 ? item.sold : item.sold + (hash(seed, block.index) - 0.5) * 0.3;
    let free = 0;
    for (const [, start, length] of block.rows) {
      for (let seat = start; seat < start + length; ) {
        const party = 1 + Math.floor(hash(seed + 100, seat) * 4);
        const taken = hash(seed + 200, seat) < share;
        for (const end = Math.min(seat + party, start + length); seat < end; seat++) {
          if (taken) seats[seat] = 1;
          else free++;
        }
      }
    }
    left.set(block.category, (left.get(block.category) ?? 0) + free);
  }
  const sold = { seats, left };
  soldBefore.set(item.id, sold);
  return sold;
}

const takenNow = (matchId: string) => mockRead<Record<string, number[]>>(keys.taken, {})[matchId] ?? [];

type StoredOrder = {
  status: string;
  paymentDueAt: string | null;
  match: { id: string };
  seats: { seat: number }[];
};

/** Seats of the visitor's orders that still count: confirmed, or waiting for payment. */
export function ownedSeats(matchId: string): number[] {
  if (!signedIn()) return [];
  const live = (order: StoredOrder) =>
    order.status === "confirmed" ||
    (order.status === "pendingPayment" && Date.parse(order.paymentDueAt ?? "") > mockNow());
  return mockRead<StoredOrder[]>(mockKeys.ticketOrders, [])
    .filter((order) => order.match.id === matchId && live(order))
    .flatMap((order) => order.seats.map((line) => line.seat));
}

/** Whether somebody else has the seat. */
export function isTaken(layout: StadiumLayout, item: Fixture): (seat: number) => boolean {
  const { seats } = soldOf(layout, item);
  const others = new Set(takenNow(item.id));
  return (seat) => seats[seat] === 1 || others.has(seat);
}

function seatsLeft(layout: StadiumLayout, item: Fixture): Map<number, number> {
  const { seats, left } = soldOf(layout, item);
  const result = new Map(left);
  const gone = new Set([...takenNow(item.id), ...ownedSeats(item.id), ...(holdOf(item.id)?.seats ?? [])]);
  for (const seat of gone) {
    const block = layout.blocks.find((b) => seat >= b.seatStart && seat < b.seatStart + b.seatCount);
    if (block && seats[seat] === 0) result.set(block.category, (result.get(block.category) ?? 1) - 1);
  }
  return result;
}

export function revisionOf(matchId: string): number {
  return mockRead<Record<string, number>>(keys.revisions, {})[matchId] ?? 1;
}

export function touch(matchId: string): void {
  mockWrite(keys.revisions, { ...mockRead<Record<string, number>>(keys.revisions, {}), [matchId]: revisionOf(matchId) + 1 });
}

/** Other customers get these seats, unless the visitor has them. */
export function takeSeats(matchId: string, seats: number[]): void {
  const mine = new Set([...ownedSeats(matchId), ...(holdOf(matchId)?.seats ?? [])]);
  const all = mockRead<Record<string, number[]>>(keys.taken, {});
  const next = new Set([...takenNow(matchId), ...seats.filter((seat) => !mine.has(seat))]);
  mockWrite(keys.taken, { ...all, [matchId]: [...next] });
  touch(matchId);
}

// --------------------------------------------------------------------- holds

type Holds = Record<string, MockHold>;

/** The visitor's hold as it was stored, even when its deadline has passed. */
export function storedHold(matchId: string): MockHold | null {
  return signedIn() ? (mockRead<Holds>(keys.holds, {})[matchId] ?? null) : null;
}

export function holdOf(matchId: string): MockHold | null {
  const hold = storedHold(matchId);
  return hold && Date.parse(hold.expiresAt) > mockNow() ? hold : null;
}

export function writeHold(matchId: string, hold: MockHold | null): void {
  const next = { ...mockRead<Holds>(keys.holds, {}) };
  if (hold) next[matchId] = hold;
  else delete next[matchId];
  mockWrite(keys.holds, next);
  touch(matchId);
}

// ------------------------------------------------------------------ controls

export function advanceClock(ms: number): void {
  mockWrite(keys.shift, mockRead<number>(keys.shift, 0) + ms);
  tellTime();
}

export function changeMatch(matchId: string, changes: Changes): void {
  mockWrite(keys.changes, {
    ...mockRead<Record<string, Changes>>(keys.changes, {}),
    [matchId]: { ...changesOf(matchId), ...changes },
  });
  touch(matchId);
}
