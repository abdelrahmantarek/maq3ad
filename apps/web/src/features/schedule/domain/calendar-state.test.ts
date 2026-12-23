import { describe, expect, it } from "vitest";
import { calendarQuery, parseCalendarState } from "./calendar-state";

const parse = (query: string) => parseCalendarState(new URLSearchParams(query));

describe("calendar address", () => {
  it("survives a round trip", () => {
    const state = {
      view: "month",
      date: "2027-01-22",
      item: { kind: "match", id: "00000001-0000-4000-8000-000000000001" },
    } as const;
    expect(calendarQuery(state)).toBe(
      "?view=month&date=2027-01-22&item=match:00000001-0000-4000-8000-000000000001",
    );
    expect(parse(calendarQuery(state))).toEqual(state);
    expect(calendarQuery({ view: null, date: null, item: null })).toBe("");
  });

  it("quietly ignores values that make no sense", () => {
    expect(parse("view=year&date=2027-02-30&item=team:1")).toEqual({ view: null, date: null, item: null });
    expect(parse("item=match:<b>")).toEqual({ view: null, date: null, item: null });
  });
});
