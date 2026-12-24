import { stadiumMap } from "@maq3ad/seatmap/core";
import type { MatchCategory, StadiumLayout } from "../api/types";

export type StadiumPaths = {
  viewBox: string;
  /** One path per category instead of a shape per block: the page stays small. */
  shapes: { category: number; color: string; d: string }[];
};

/** Blocks that are not on sale in this match: part of the stadium, but of no category. */
const closed = { id: 0, color: "var(--mq-line-control)" };

export function planOf(layout: StadiumLayout, categories: Pick<MatchCategory, "id" | "color">[]): StadiumPaths {
  const { viewBox, blocks } = stadiumMap(layout);
  const priced = new Set(categories.map(({ id }) => id));
  return {
    viewBox,
    shapes: [...categories, closed]
      .map(({ id, color }) => ({
        category: id,
        color,
        d: blocks
          .filter((block) => (priced.has(block.category) ? block.category : closed.id) === id)
          .map((block) => `M${block.points.replaceAll(" ", "L")}z`)
          .join(""),
      }))
      .filter(({ d }) => d !== ""),
  };
}
