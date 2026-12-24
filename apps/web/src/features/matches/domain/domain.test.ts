import stored from "@maq3ad/seatmap/layouts/grand-oasis.json";
import { describe, expect, it } from "vitest";
import ar from "@/i18n/ar/matches";
import en from "@/i18n/en/matches";
import type { MatchSummary, StadiumLayout } from "../api/types";
import { contrastWithWhite, crestColor } from "./crest";
import { applyFilters, filterSearch, hasFilters, maxQueryLength, monthsOf, noFilters, parseFilters } from "./filters";
import { addMonths, monthWeeks } from "./month";
import { matchName, matchSummary, placeName, roundName } from "./names";
import { planOf } from "./plan";
import { statusAt } from "./sale";
import { countFree, placeOf } from "./stadium";
import { addDays, instantOf } from "./zoned";

const layout = stored as unknown as StadiumLayout;

describe("times of the stadium", () => {
  it("turns a wall clock into an instant, in winter and in summer", () => {
    expect(instantOf("2027-01-22", "20:00", "Africa/Cairo")).toBe("2027-01-22T18:00:00Z");
    expect(instantOf("2027-07-22", "20:00", "Africa/Cairo")).toBe("2027-07-22T17:00:00Z");
  });

  it("keeps to the clock on the days it changes", () => {
    // Cairo moves ahead at midnight on 30 April 2027 and back on 29 October.
    expect(instantOf("2027-04-29", "20:00", "Africa/Cairo")).toBe("2027-04-29T18:00:00Z");
    expect(instantOf("2027-04-30", "20:00", "Africa/Cairo")).toBe("2027-04-30T17:00:00Z");
    expect(instantOf("2027-10-29", "20:00", "Africa/Cairo")).toBe("2027-10-29T18:00:00Z");
  });

  it("adds days over the end of a month and a year", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
  });
});

describe("a month on the calendar", () => {
  it("has whole weeks from Sunday to Saturday", () => {
    const weeks = monthWeeks("2027-01");
    // 1 January 2027 is a Friday, so the first week is almost all December.
    expect(weeks[0]![0]).toEqual({ date: "2026-12-27", inMonth: false });
    expect(weeks[0]![5]).toEqual({ date: "2027-01-01", inMonth: true });
    expect(weeks.at(-1)!.some((day) => day.date === "2027-01-31")).toBe(true);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
  });

  it("shows every day of any month once", () => {
    for (let month = "2026-01"; month < "2028-01"; month = addMonths(month, 1)) {
      const days = monthWeeks(month)
        .flat()
        .filter((day) => day.inMonth);
      const [year, number] = month.split("-").map(Number) as [number, number];
      expect(days.length).toBe(new Date(Date.UTC(year, number, 0)).getUTCDate());
    }
  });
});

describe("places of seats", () => {
  it("finds the block, the row and the number", () => {
    expect(placeOf(layout, 0)).toMatchObject({ block: { label: "101" }, row: 1, number: 1 });
    expect(placeOf(layout, 24)).toMatchObject({ row: 1, number: 25 });
    expect(placeOf(layout, 25)).toMatchObject({ row: 2, number: 1 });
    const last = placeOf(layout, layout.seatCount - 1)!;
    expect(last.block).toBe(layout.blocks.at(-1));
    expect(last.number).toBe(last.block.rows.at(-1)![2]);
  });

  it("agrees with the ranges of the layout for every seat", () => {
    let wrong = 0;
    for (const block of layout.blocks) {
      for (const [row, start, count] of block.rows) {
        for (const seat of [start, start + count - 1]) {
          const place = placeOf(layout, seat);
          if (place?.block !== block || place.row !== row || place.number !== seat - start + 1) wrong++;
        }
      }
    }
    expect(wrong).toBe(0);
  });

  it("knows no seats outside the stadium", () => {
    for (const seat of [-1, layout.seatCount, 1.5, Number.NaN]) expect(placeOf(layout, seat)).toBeNull();
  });

  it("counts what is free", () => {
    expect(countFree(Uint8Array.from([0, 1, 0, 0, 2]), 1, 3)).toBe(2);
  });
});

describe("the stadium from above", () => {
  const categories = [1, 2, 3, 4].map((id) => ({ id, color: `#00000${id}` }));
  const blocksIn = (d: string) => d.split("z").length - 1;

  it("has one shape per category, with every block in it", () => {
    const { shapes } = planOf(layout, categories);
    expect(shapes.map(({ category, color }) => ({ id: category, color }))).toEqual(categories);
    expect(shapes.reduce((sum, { d }) => sum + blocksIn(d), 0)).toBe(layout.blocks.length);
  });

  it("keeps the blocks without a price, in a colour of no category", () => {
    const { shapes } = planOf(layout, categories.slice(1));
    expect(shapes.map(({ category }) => category)).toEqual([2, 3, 4, 0]);
    expect(categories.map(({ color }) => color)).not.toContain(shapes[3]!.color);
    expect(blocksIn(shapes[3]!.d)).toBe(layout.blocks.filter((block) => block.category === 1).length);
  });
});

const match = (home: string, away: string, competition: string, kickoffAt: string) =>
  ({
    home: { slug: home },
    away: { slug: away },
    competition: { slug: competition },
    kickoffAt,
    stadium: { timeZone: "Asia/Riyadh" },
  }) as MatchSummary;

describe("filters", () => {
  const matches = [
    match("a", "b", "cup", "2027-01-31T18:00:00Z"),
    // Already February on the stadium's calendar.
    match("c", "a", "league", "2027-01-31T22:30:00Z"),
    match("c", "d", "league", "2027-02-10T18:00:00Z"),
  ];

  it("come from the address and go back to it", () => {
    const filters = parseFilters(new URLSearchParams("team=a&month=2027-02&view=x"));
    expect(filters).toEqual({ ...noFilters, team: "a", month: "2027-02" });
    expect(filterSearch(filters)).toBe("?team=a&month=2027-02");
    expect(filterSearch(noFilters)).toBe("");
  });

  it("ignore what cannot be a filter", () => {
    expect(parseFilters(new URLSearchParams("team=<b>&month=2027-13&day=yesterday&competition="))).toEqual(noFilters);
  });

  it("find a team at home and away, and go by the stadium's calendar", () => {
    expect(applyFilters(matches, { ...noFilters, team: "a" })).toHaveLength(2);
    expect(applyFilters(matches, { ...noFilters, month: "2027-02" })).toHaveLength(2);
    expect(applyFilters(matches, { ...noFilters, team: "a", month: "2027-02" })).toEqual([matches[1]]);
    expect(applyFilters(matches, { ...noFilters, day: "2027-02-01" })).toEqual([matches[1]]);
    expect(applyFilters(matches, { ...noFilters, team: "a", month: "2027-02" }, ["month"])).toHaveLength(2);
    expect(monthsOf(matches)).toEqual(["2027-01", "2027-02"]);
  });
});

describe("the search", () => {
  const named = (home: [string, string], away: [string, string], stadium: [string, string], city: [string, string]) => {
    const name = ([ar, en]: [string, string]) => ({ ar, en });
    return {
      ...match("a", "b", "cup", "2027-01-31T18:00:00Z"),
      home: { slug: "a", name: name(home) },
      away: { slug: "b", name: name(away) },
      stadium: { name: name(stadium), city: name(city), timeZone: "Asia/Riyadh" },
    } as MatchSummary;
  };
  const falcons = named(["صقور الواحة", "Oasis Falcons"], ["نجوم المرسى", "Marsa Stars"], ["ملعب الواحة الكبير", "Grand Oasis Stadium"], ["الرياض", "Riyadh"]);
  const lions = named(["أسود الوادي", "Valley Lions"], ["أمواج الميناء", "Harbour Waves"], ["ملعب المرجان الأزرق", "Blue Coral Stadium"], ["جدة", "Jeddah"]);
  const find = (q: string) => applyFilters([falcons, lions], { ...noFilters, q });

  it("finds a team, a stadium or a city in either language", () => {
    for (const q of ["صقور", "المرسى", "الواحة الكبير", "الرياض", "falcons", "Grand Oasis", "RIYADH"]) expect(find(q), q).toEqual([falcons]);
    for (const q of ["الميناء", "المرجان", "جدة", "jeddah"]) expect(find(q), q).toEqual([lions]);
    expect(find("ملعب")).toHaveLength(2);
    expect(find("فريق آخر")).toEqual([]);
  });

  it("does not mind how it is spelled", () => {
    for (const q of ["الواحه", "صُقُور", "نجوم المرسي", "  صقور   المرسى ", "صقـــور"]) expect(find(q), q).toEqual([falcons]);
    for (const q of ["اسود", "إسود", "جده", "امواج"]) expect(find(q), q).toEqual([lions]);
  });

  it("wants every word, in any order, and narrows with the other filters", () => {
    expect(find("نجوم صقور")).toEqual([falcons]);
    expect(find("نجوم أسود")).toEqual([]);
    expect(applyFilters([falcons, lions], { ...noFilters, q: "ملعب", team: "c" })).toEqual([]);
    expect(applyFilters([falcons, lions], { ...noFilters, q: " " })).toHaveLength(2);
  });

  it("goes through the address, without what surrounds it and no longer than it may be", () => {
    const search = filterSearch({ ...noFilters, q: " صقور الواحة ", team: "a" });
    expect(parseFilters(new URLSearchParams(search))).toEqual({ ...noFilters, q: "صقور الواحة", team: "a" });
    expect(filterSearch({ ...noFilters, q: "  " })).toBe("");
    expect(hasFilters(parseFilters(new URLSearchParams("q=%20%20")))).toBe(false);
    expect(parseFilters(new URLSearchParams({ q: "x".repeat(500) })).q).toHaveLength(maxQueryLength);
  });
});

describe("the state of a sale", () => {
  const sale = {
    salesStatus: "onSale",
    kickoffAt: "2027-01-22T18:00:00Z",
    salesCloseAt: "2027-01-22T17:00:00Z",
  } as const;
  const at = (time: string) => Date.parse(`2027-01-22T${time}:00Z`);

  it("closes and ends with time, whatever an older answer says", () => {
    expect(statusAt(sale, null)).toBe("onSale");
    expect(statusAt(sale, at("16:59"))).toBe("onSale");
    expect(statusAt(sale, at("17:00"))).toBe("closed");
    expect(statusAt(sale, at("20:00"))).toBe("finished");
    expect(statusAt({ ...sale, salesStatus: "cancelled" }, at("20:00"))).toBe("cancelled");
  });
});

describe("crests", () => {
  it("take the team's first colour, or the second where the first is too pale to read", () => {
    expect(crestColor(["#0b3d91", "#fbbf24"])).toBe("#0b3d91");
    expect(crestColor(["#fbbf24", "#0b3d91"])).toBe("#0b3d91");
    expect(crestColor(["#fbbf24", "#ffffff"])).toBe("#fbbf24");
    expect(contrastWithWhite("#000000")).toBeCloseTo(21);
  });
});

describe("names", () => {
  const match = {
    home: { name: { ar: "أ", en: "A" } },
    away: { name: { ar: "ب", en: "B" } },
    competition: { name: { ar: "دوري", en: "League" } },
    round: { ar: "الجولة ١", en: "Matchday 1" },
    stadium: { name: { ar: "ملعب", en: "Stadium" }, city: { ar: "مدينة", en: "City" } },
  } as unknown as MatchSummary;

  it("follow the order and the punctuation of each language", () => {
    expect(matchName(match, "en", en)).toBe("A v B");
    expect(matchName(match, "ar", ar)).toBe("أ ضد ب");
    expect(roundName(match, "en", en)).toBe("League, Matchday 1");
    expect(roundName({ ...match, round: null }, "en", en)).toBe("League");
    expect(placeName(match.stadium, "ar", ar)).toBe("ملعب، مدينة");
  });

  it("describe a page by what only this match has", () => {
    const dated = { ...match, kickoffAt: "2027-01-22T18:00:00Z", stadium: { ...match.stadium, timeZone: "Africa/Cairo" } };
    expect(matchSummary(dated, "en", en)).toMatch(/^A v B, Friday,? 22 January 2027, Stadium, City\. League, Matchday 1\. /);
    expect(matchSummary(dated, "ar", ar)).toContain("أ ضد ب، الجمعة، 22 يناير 2027، ملعب، مدينة. دوري، الجولة 1.");
  });
});
