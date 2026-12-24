import { describe, expect, it } from "vitest";
import { formatLocale } from "@/i18n/config";
import { areas, pitches, summaryOf } from "../api/mock-catalogue";
import { dayOf } from "../api/mock-schedule";
import type { AvailabilityDay } from "../api/types";
import { chooseDay, dayState, groupSlots, nextOpenDay, relativeDay, startsWeek } from "./days";
import { filterPitches, filtersToSearch, hasFilters, noFilters, normalizeText, parseFilters } from "./filters";
import { clockLabel, describePeak, groupOpeningHours, weekdayName } from "./hours";

const zone = "Asia/Riyadh";
const nobody = { now: Date.parse("2027-01-20T06:00:00Z"), mine: new Set<string>(), taken: new Set<string>() };
const pitch = pitches[0]!;
const day = (date: string, state: "open" | "full" | "closed"): AvailabilityDay => {
  const base = dayOf(pitch, date, nobody);
  if (state === "closed") return { ...base, closed: true, slots: [] };
  return { ...base, slots: base.slots.map((slot) => ({ ...slot, status: state === "open" ? "free" : "taken" })) };
};

describe("days", () => {
  const days = [day("2027-01-20", "full"), day("2027-01-21", "closed"), day("2027-01-22", "open"), day("2027-01-23", "open")];

  it("tells open, full and closed days apart", () => {
    expect(days.map(dayState)).toEqual(["full", "closed", "open", "open"]);
  });

  it("shows the day in the address, else the first with a free hour", () => {
    expect(chooseDay(days, "2027-01-23")?.date).toBe("2027-01-23");
    expect(chooseDay(days, "2027-01-20")?.date).toBe("2027-01-20");
    for (const bad of [null, "2027-03-01", "nonsense"]) expect(chooseDay(days, bad)?.date).toBe("2027-01-22");
    expect(chooseDay([], null)).toBeNull();
    expect(nextOpenDay(days, "2027-01-22")?.date).toBe("2027-01-23");
    expect(nextOpenDay(days, "2027-01-23")).toBeNull();
  });

  it("opens a week on Saturday, but never before the first day", () => {
    expect(days.map(startsWeek)).toEqual([false, false, false, true]);
    expect(startsWeek({ weekday: 6 }, 0)).toBe(false);
  });

  it("names today and tomorrow", () => {
    expect(relativeDay("2027-01-20", "2027-01-20")).toBe("today");
    expect(relativeDay("2027-02-01", "2027-01-31")).toBe("tomorrow");
    expect(relativeDay("2027-01-22", "2027-01-20")).toBeNull();
  });

  it("groups hours, with those after midnight last", () => {
    const late = { ...pitch, openingHours: pitch.openingHours.map((h) => ({ ...h, opens: "10:00", closes: "02:00" })) };
    const groups = groupSlots(dayOf(late, "2027-01-20", nobody), zone);
    expect(groups.map((group) => [group.part, group.slots.length])).toEqual([
      ["morning", 2],
      ["afternoon", 5],
      ["evening", 7],
      ["afterMidnight", 2],
    ]);
  });
});

describe("opening hours and peak times", () => {
  it("joins equal neighbouring days, Saturday first", () => {
    expect(groupOpeningHours(pitch.openingHours)).toEqual([
      { weekdays: [6, 0, 1, 2, 3, 4, 5], opens: "08:00", closes: "24:00" },
    ]);
    const varied = pitch.openingHours
      .filter((entry) => entry.weekday !== 1)
      .map((entry) => (entry.weekday === 5 ? { ...entry, opens: "14:00" } : entry));
    expect(groupOpeningHours(varied).map((group) => [group.weekdays, group.opens])).toEqual([
      [[6, 0], "08:00"],
      [[1], null],
      [[2, 3, 4], "08:00"],
      [[5], "14:00"],
    ]);
  });

  it("recognises rules for every day and for whole days", () => {
    expect(describePeak(pitch.peakRules, pitch.openingHours)).toEqual([
      { everyDay: true, weekdays: [6, 0, 1, 2, 3, 4, 5], allDay: false, from: "17:00", to: "24:00" },
      { everyDay: false, weekdays: [5, 6], allDay: true, from: "00:00", to: "24:00" },
    ]);
  });

  describe("keeps the peak to the opening hours", () => {
    const week = [0, 1, 2, 3, 4, 5, 6] as const;
    const open = (opens: string, closes: string) => week.map((weekday) => ({ weekday, opens, closes }));
    const evenings = { weekdays: [...week], from: "17:00", to: "24:00" };
    const lines = (...args: Parameters<typeof describePeak>) =>
      describePeak(...args).map(({ everyDay, weekdays, allDay, from, to }) => [
        everyDay ? "every day" : weekdays,
        allDay ? "all day" : `${from}-${to}`,
      ]);

    it("ends with the pitch, not at the midnight of the rule", () => {
      expect(lines([evenings], open("08:00", "22:00"))).toEqual([["every day", "17:00-22:00"]]);
      expect(lines([evenings], open("18:00", "24:00"))).toEqual([["every day", "all day"]]);
      expect(lines([evenings], open("08:00", "16:00"))).toEqual([]);
    });

    it("writes days that close at another hour, or not at all, apart", () => {
      const hours = open("08:00", "22:00")
        .filter((entry) => entry.weekday !== 1)
        .map((entry) => (entry.weekday === 5 ? { ...entry, closes: "24:00" } : entry));
      expect(lines([evenings], hours)).toEqual([
        [[6, 0, 2, 3, 4], "17:00-22:00"],
        [[5], "17:00-24:00"],
      ]);
      expect(lines([evenings], hours.filter((entry) => entry.weekday !== 5))).toEqual([["every day", "17:00-22:00"]]);
      expect(lines([evenings], [])).toEqual([]);
    });

    it("counts the hours after midnight with the day they fall on", () => {
      const late = open("16:00", "02:00");
      expect(lines([evenings], late)).toEqual([["every day", "17:00-24:00"]]);
      expect(lines([{ weekdays: [5, 6], from: "00:00", to: "24:00" }], late)).toEqual([[[5, 6], "all day"]]);
      expect(lines([{ weekdays: [5], from: "00:00", to: "17:00" }], late)).toEqual([
        [[5], "00:00-02:00"],
        [[5], "16:00-17:00"],
      ]);
      expect(lines([evenings], open("00:00", "00:00"))).toEqual([["every day", "17:00-24:00"]]);
    });
  });

  it("writes weekdays and times in the page's language", () => {
    expect(weekdayName(0, "en-GB")).toBe("Sunday");
    expect(weekdayName(5, formatLocale.ar)).toBe("الجمعة");
    expect(clockLabel("17:00", "en-GB")).toBe("17:00");
    expect(clockLabel("24:00", "en-GB")).toBe("0:00");
    expect(clockLabel("08:00", formatLocale.ar)).toContain("8:00");
  });
});

describe("filters", () => {
  const all = pitches.map(summaryOf);
  const read = (search: string) => parseFilters(new URLSearchParams(search), areas);
  const slugs = (search: string) => filterPitches(all, read(search)).map((item) => item.slug);

  it("folds Arabic spellings, marks and digits", () => {
    expect(normalizeText("  الوَاجِهـة   البحريّة ")).toBe("الواجهه البحريه");
    expect(normalizeText("أإآٱ مؤسسة هانئ على ٥")).toBe("اااا موسسه هاني علي 5");
    expect(normalizeText("CAFÉ")).toBe("cafe");
  });

  it("combines filters", () => {
    expect(slugs("")).toHaveLength(8);
    expect(slugs("?sport=padel")).toEqual(["zaytoun-padel", "nakheel-padel"]);
    expect(slugs("?sport=padel&cover=outdoor")).toEqual(["nakheel-padel"]);
    expect(slugs("?area=centre&cover=indoor")).toEqual(["midan-basket"]);
    expect(slugs("?sport=basketball&area=rawda")).toEqual([]);
  });

  it("searches names in both languages, whatever the spelling", () => {
    expect(slugs(`?q=${encodeURIComponent("بادل نخيل")}`)).toEqual(["nakheel-padel"]);
    expect(slugs(`?q=${encodeURIComponent("الواجهه")}`)).toEqual(["waterfront-tennis"]);
    expect(slugs("?q=ROOFTOP")).toEqual(["centre-5"]);
    expect(slugs("?q=%20%20")).toHaveLength(8);
    expect(slugs("?q=zzz")).toEqual([]);
  });

  it("ignores values that mean nothing and survives a round trip", () => {
    expect(read("?sport=chess&area=moon&cover=maybe")).toEqual(noFilters);
    expect(hasFilters(noFilters)).toBe(false);
    const filters = read("?sport=tennis&area=rawda&cover=outdoor&q=rawda");
    expect(read(filtersToSearch(filters))).toEqual(filters);
    expect(read(`?q=${"a".repeat(500)}`).q).toHaveLength(60);
  });
});
