import { expect, it } from "vitest";
import { teams } from "../api/mock-catalogue";
import { crests } from ".";

it("has a badge for every club that plays", () => {
  expect(teams.map(({ slug }) => slug).filter((slug) => !crests[slug])).toEqual([]);
});
