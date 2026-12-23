import { expect, it } from "vitest";
import ar from "./ar";
import en from "./en";

type Tree = { [key: string]: Tree | string | string[] };

function leaves(tree: Tree, path = ""): Map<string, string> {
  const found = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    if (typeof value === "string") found.set(`${path}${key}`, value);
    else if (value) for (const [k, v] of leaves(value as Tree, `${path}${key}.`)) found.set(k, v);
  }
  return found;
}

const arabic = leaves(ar as unknown as Tree);
const english = leaves(en as unknown as Tree);
const slots = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

it("has the same texts in both languages, none of them empty", () => {
  expect([...english.keys()].sort()).toEqual([...arabic.keys()].sort());
  for (const [key, text] of [...arabic, ...english]) expect(text.trim(), key).not.toBe("");
});

it("uses the same placeholders in both languages", () => {
  // The Arabic forms for one and two say the number in the word itself.
  for (const [key, text] of arabic) {
    if (/\.(one|two)$/.test(key)) continue;
    expect(slots(english.get(key) ?? ""), key).toEqual(slots(text));
  }
});
