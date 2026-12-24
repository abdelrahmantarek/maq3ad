import { addDays, instantOf } from "../domain/zoned";
import type { Competition, Localized, StadiumRef, Team } from "./types";

/* A fictional season. Every name comes from the list the server is seeded with. */

const uuid = (group: number, n: number) => `${String(group).padStart(8, "0")}-0000-4000-8000-${String(n).padStart(12, "0")}`;

const team = (n: number, slug: string, ar: string, en: string, short: string, colors: [string, string]): Team => ({
  id: uuid(21, n),
  slug,
  name: { ar, en },
  short,
  colors,
});

export const teams: Team[] = [
  team(1, "oasis-falcons", "صقور الواحة", "Oasis Falcons", "SQW", ["#0f766e", "#f8fafc"]),
  team(2, "marsa-stars", "نجوم المرسى", "Marsa Stars", "NJM", ["#1e3a8a", "#fbbf24"]),
  team(3, "plateau-knights", "فرسان الهضبة", "Plateau Knights", "FRH", ["#b91c1c", "#f8fafc"]),
  team(4, "harbour-waves", "أمواج الميناء", "Harbour Waves", "AMJ", ["#0ea5e9", "#0c4a6e"]),
  team(5, "dune-tigers", "نمور الكثبان", "Dune Tigers", "NMR", ["#ea580c", "#111827"]),
  team(6, "plain-eagles", "نسور السهل", "Plain Eagles", "NSR", ["#15803d", "#f8fafc"]),
  team(7, "valley-lions", "أسود الوادي", "Valley Lions", "USD", ["#7f1d1d", "#facc15"]),
  team(8, "coast-cheetahs", "فهود الساحل", "Coast Cheetahs", "FHD", ["#6d28d9", "#f8fafc"]),
];

const cup: Competition = {
  id: uuid(22, 1),
  slug: "silver-palm-cup",
  name: { ar: "كأس النخلة الفضية", en: "Silver Palm Cup" },
};
const league: Competition = {
  id: uuid(22, 2),
  slug: "eight-oases-league",
  name: { ar: "دوري الواحات الثماني", en: "Eight Oases League" },
};
export const competitions: Competition[] = [cup, league];

export const timeZone = "Asia/Riyadh";

/** The slug of a stadium also names its layout file. */
export const stadiums = {
  oasis: {
    id: uuid(23, 1),
    slug: "grand-oasis",
    name: { ar: "ملعب الواحة الكبير", en: "Grand Oasis Stadium" },
    city: { ar: "الرياض", en: "Riyadh" },
    timeZone,
  },
  coral: {
    id: uuid(23, 2),
    slug: "blue-coral",
    name: { ar: "ملعب المرجان الأزرق", en: "Blue Coral Stadium" },
    city: { ar: "جدة", en: "Jeddah" },
    timeZone,
  },
  sail: {
    id: uuid(23, 3),
    slug: "white-sail",
    name: { ar: "ملعب الشراع الأبيض", en: "White Sail Stadium" },
    city: { ar: "الدمام", en: "Dammam" },
    timeZone,
  },
} satisfies Record<string, StadiumRef>;

const arabic = (n: number) => new Intl.NumberFormat("ar-EG").format(n);
const matchday = (n: number): Localized => ({ ar: `الجولة ${arabic(n)}`, en: `Matchday ${n}` });
const group = (n: number): Localized => ({
  ar: `دور المجموعات · الجولة ${arabic(n)}`,
  en: `Group stage · Matchday ${n}`,
});

export type Fixture = {
  id: string;
  slug: string;
  competition: Competition;
  round: Localized;
  home: Team;
  away: Team;
  stadium: StadiumRef;
  /** Days after the day the season is anchored to, and the time on the stadium's clock. */
  day: number;
  time: string;
  /** Day sales open; they close an hour before kick-off. */
  opens: number;
  /** Staff paused the sale. */
  paused: boolean;
  /** Share of the seats that other people have already. */
  sold: number;
  /** Prices of the four categories, in halalas and before the fee; 0 for one that is not on sale. */
  prices: [number, number, number, number];
  /** Sold with the stadium's next layout: straight stands with open corners. */
  rebuilt: boolean;
  /** In no list, only at its own address. */
  unlisted: boolean;
};

type Extra = Partial<Pick<Fixture, "stadium" | "opens" | "paused" | "prices" | "rebuilt" | "unlisted">>;

let count = 0;
function fixture(
  day: number,
  time: string,
  competition: Competition,
  round: Localized,
  home: string,
  away: string,
  sold: number,
  factor: number,
  extra: Extra = {},
): Fixture {
  const find = (slug: string) => teams.find((item) => item.slug === slug) as Team;
  const price = (riyals: number) => Math.round((riyals * factor) / 10) * 1000;
  return {
    id: uuid(24, ++count),
    slug: `${home}-${away}`,
    competition,
    round,
    home: find(home),
    away: find(away),
    stadium: stadiums.oasis,
    day,
    time,
    opens: day - 21,
    paused: false,
    sold,
    prices: [price(1200), price(750), price(450), price(250)],
    rebuilt: false,
    unlisted: false,
    ...extra,
  };
}

/** Every state a match can be in, whatever day it is looked at. */
export const fixtures: Fixture[] = [
  fixture(-3, "20:00", league, matchday(5), "valley-lions", "coast-cheetahs", 0.9, 1),
  // Always less than 48 hours away: the seats can be bought but no longer cancelled.
  fixture(1, "20:00", league, matchday(6), "harbour-waves", "dune-tigers", 0.82, 1),
  fixture(5, "18:00", league, matchday(6), "oasis-falcons", "marsa-stars", 0.62, 1),
  fixture(6, "20:30", league, matchday(6), "plateau-knights", "plain-eagles", 0.35, 0.8),
  fixture(8, "19:00", cup, group(1), "coast-cheetahs", "oasis-falcons", 1, 1.2, { stadium: stadiums.sail }),
  fixture(9, "20:00", cup, group(1), "marsa-stars", "valley-lions", 0.48, 1.2, { stadium: stadiums.coral }),
  fixture(12, "17:30", league, matchday(7), "dune-tigers", "oasis-falcons", 0.4, 1, { stadium: stadiums.sail }),
  fixture(13, "20:00", league, matchday(7), "marsa-stars", "plateau-knights", 0.55, 1, { stadium: stadiums.coral }),
  fixture(15, "20:00", cup, group(2), "plain-eagles", "harbour-waves", 0.2, 1.2),
  fixture(19, "18:30", league, matchday(8), "valley-lions", "dune-tigers", 0.28, 1, { paused: true }),
  fixture(20, "20:00", league, matchday(8), "oasis-falcons", "plateau-knights", 0.3, 1),
  fixture(26, "20:00", cup, group(3), "harbour-waves", "coast-cheetahs", 0.12, 1.2, { opens: -1 }),
  fixture(33, "20:00", cup, { ar: "نصف النهائي", en: "Semi-final" }, "oasis-falcons", "valley-lions", 0, 1.6, { opens: 10 }),
  fixture(47, "20:30", cup, { ar: "النهائي", en: "Final" }, "marsa-stars", "dune-tigers", 0, 2, { opens: 24 }),
  // The first stadium after its stands were laid out anew, with one category that is not on sale.
  fixture(16, "20:00", league, matchday(7), "plain-eagles", "coast-cheetahs", 0.4, 1, {
    prices: [120_000, 0, 45_000, 25_000],
    rebuilt: true,
    unlisted: true,
  }),
];

export const categoryNames: { id: number; name: Localized; color: string }[] = [
  { id: 1, name: { ar: "الفئة الأولى", en: "Category 1" }, color: "#f5c542" },
  { id: 2, name: { ar: "الفئة الثانية", en: "Category 2" }, color: "#38bdf8" },
  { id: 3, name: { ar: "الفئة الثالثة", en: "Category 3" }, color: "#a78bfa" },
  { id: 4, name: { ar: "الفئة الرابعة", en: "Category 4" }, color: "#4ade80" },
];

export const policy = {
  maxSeatsPerCustomer: 6,
  holdMinutes: 10,
  paymentMinutes: 5,
  cancelUntilHoursBefore: 48,
  feeRatePercent: 5,
  gatesOpenHoursBefore: 2,
};

export function datesOf(item: Fixture, anchor: string): { kickoffAt: string; salesOpenAt: string } {
  return {
    kickoffAt: instantOf(addDays(anchor, item.day), item.time, item.stadium.timeZone),
    salesOpenAt: instantOf(addDays(anchor, item.opens), "10:00", item.stadium.timeZone),
  };
}
