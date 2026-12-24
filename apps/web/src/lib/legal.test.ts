import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, it } from "vitest";
import ar from "@/i18n/ar";
import en from "@/i18n/en";
import { sampleContact, statedRules, type LegalDocument } from "./legal";

const pages = ["terms", "privacy", "cancellation", "cookies", "contact"] as const;
const links = ["terms", "privacy", "cancellation", "cookies", "contact", "bookings", "account"];
const operator = ["operator", "email", "country"];

const texts = (doc: LegalDocument) =>
  doc.sections.flatMap((s) => [...(s.text ?? []), ...(s.list ?? []), ...(s.after ?? []), ...(s.table?.rows.flat() ?? [])]);

it.each(pages)("%s has the same parts, in the same order, in both languages", (page) => {
  const ids = ar.legal[page].sections.map((s) => s.id);
  expect(en.legal[page].sections.map((s) => s.id)).toEqual(ids);
  expect(new Set(ids).size).toBe(ids.length);
});

it.each(pages)("%s only uses placeholders that get a value", (page) => {
  const known = new Set([...links, ...operator, ...Object.keys(statedRules)]);
  for (const doc of [ar.legal[page], en.legal[page]]) {
    const used = texts(doc).flatMap((text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!));
    expect(used.filter((name) => !known.has(name))).toEqual([]);
  }
});

it.each(pages)("%s fills every column of its tables", (page) => {
  for (const { table } of [...ar.legal[page].sections, ...en.legal[page].sections]) {
    for (const row of table?.rows ?? []) expect(row).toHaveLength(table!.head.length);
  }
});

it("lists every cookie and storage key found in the code", () => {
  const src = join(import.meta.dirname, "..");
  const used = readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.|^i18n/.test(file))
    .flatMap((file) => [...readFileSync(join(src, file), "utf8").matchAll(/["'`](mq[:_][a-z][a-z-]*)/g)])
    .map((match) => match[1]);
  expect(used).toContain("mq:contact-draft");

  for (const texts of [ar, en]) {
    const listed = texts.legal.cookies.sections.flatMap((s) => s.table?.rows.map((row) => row[0]) ?? []);
    expect(listed).toEqual(expect.arrayContaining([...new Set(used), "mq_session"]));
  }
});

it("shows no phone number that could be somebody's", () => {
  // Set aside for fiction, and the range the server's demo mode draws from.
  for (const { phone } of Object.values(sampleContact)) expect(phone).toMatch(/^\+447700900\d{3}$/);
});
