import { stadiumMap } from "@maq3ad/seatmap/core";
import type { MatchCategory, StadiumLayout } from "../api/types";

export type StadiumPaths = {
  viewBox: string;
  /** One path per category instead of a shape per block: the page stays small. */
  shapes: { category: number; color: string; d: string }[];
};

export function planOf(layout: StadiumLayout, categories: MatchCategory[]): StadiumPaths {
  const { viewBox, blocks } = stadiumMap(layout);
  return {
    viewBox,
    shapes: categories.map(({ id, color }) => ({
      category: id,
      color,
      d: blocks
        .filter((block) => block.category === id)
        .map((block) => `M${block.points.replaceAll(" ", "L")}z`)
        .join(""),
    })),
  };
}
