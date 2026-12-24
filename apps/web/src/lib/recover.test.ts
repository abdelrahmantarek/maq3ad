import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mayReload, reloadPage } from "./recover";

const kept = new Map<string, string>();
const reload = vi.fn();

beforeEach(() => {
  kept.clear();
  reload.mockClear();
  vi.stubGlobal("sessionStorage", {
    getItem: (name: string) => kept.get(name) ?? null,
    setItem: (name: string, value: string) => void kept.set(name, value),
  });
  vi.stubGlobal("window", { location: { reload } });
});

afterEach(() => vi.unstubAllGlobals());

it("loads a failed page again once, and not again for a minute", () => {
  const start = Date.UTC(2027, 0, 1);
  expect(mayReload(start)).toBe(true);
  reloadPage(start);
  expect(reload).toHaveBeenCalledOnce();
  expect(mayReload(start + 5_000)).toBe(false);
  expect(mayReload(start + 61_000)).toBe(true);
});

it("never does so by itself where nothing can be remembered", () => {
  vi.stubGlobal("sessionStorage", {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
  });
  expect(mayReload()).toBe(false);
  reloadPage();
  expect(reload).toHaveBeenCalledOnce();
});
