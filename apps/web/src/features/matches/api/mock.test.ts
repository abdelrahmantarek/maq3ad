import { beforeEach, describe, expect, it } from "vitest";
import { mockClear } from "@/lib/api";
import { mockMatches as api } from "./mock";
import { setScenario } from "./mock-world";

beforeEach(() => {
  mockClear();
  setScenario({ latencyMs: 0 });
});

describe("the stadiums of the season", () => {
  it("stand in three cities, all of them with matches to come", async () => {
    const { items } = await api.listMatches({ pageSize: 100 });
    expect([...new Set(items.map((item) => item.stadium.city.en))].sort()).toEqual(["Dammam", "Jeddah", "Riyadh"]);
    expect(new Set(items.map((item) => item.stadium.timeZone))).toEqual(new Set(["Asia/Riyadh"]));
  });

  it("each serve the layout their matches are sold with, and no other", async () => {
    const { items } = await api.listMatches({ pageSize: 100 });
    const one = new Map(items.map((item) => [item.stadium.slug, item.slug]));
    const matches = await Promise.all([...one.values()].map((slug) => api.getMatch(slug)));
    expect(new Set(matches.map((match) => match.seatCount)).size).toBe(3);
    for (const { stadium, layoutKey, layoutVersion, seatCount, categories } of matches) {
      expect(layoutKey).toBe(stadium.slug);
      expect(await api.getLayout(stadium.slug, layoutVersion)).toMatchObject({ version: layoutVersion, seatCount });
      expect(categories.map((category) => category.id)).toEqual([1, 2, 3, 4]);
      for (const other of matches.filter((match) => match.stadium.slug !== stadium.slug)) {
        await expect(api.getLayout(other.stadium.slug, layoutVersion)).rejects.toMatchObject({ status: 404 });
      }
    }
  });
});
