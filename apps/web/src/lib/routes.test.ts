import { expect, it } from "vitest";
import { isCurrent, localePath, swapLocale } from "./routes";
import { pageWindow } from "./pages";

it("builds paths under the language", () => {
  expect(localePath("ar")).toBe("/ar");
  expect(localePath("en", "/matches")).toBe("/en/matches");
});

it("keeps the page when the language changes", () => {
  expect(swapLocale("/ar/matches/abc", "en")).toBe("/en/matches/abc");
  expect(swapLocale("/ar", "en")).toBe("/en");
  expect(swapLocale("/", "en")).toBe("/en");
});

it("marks a section on its inner pages, and home only on home", () => {
  expect(isCurrent("/ar/matches/abc", "/ar/matches")).toBe(true);
  expect(isCurrent("/ar/matchesx", "/ar/matches")).toBe(false);
  expect(isCurrent("/ar/matches", "/ar")).toBe(false);
  expect(isCurrent("/ar", "/ar")).toBe(true);
});

it("offers the first, last and neighbouring pages", () => {
  expect(pageWindow(6, 12)).toEqual([1, null, 5, 6, 7, null, 12]);
  expect(pageWindow(1, 3)).toEqual([1, 2, 3]);
  expect(pageWindow(4, 12)).toEqual([1, 2, 3, 4, 5, null, 12]);
  expect(pageWindow(12, 12)).toEqual([1, null, 9, 10, 11, 12]);
});
