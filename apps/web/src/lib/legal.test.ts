import { expect, it } from "vitest";
import ar from "@/i18n/ar";
import en from "@/i18n/en";
import { statedRules, type LegalDocument } from "./legal";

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

it("lists every cookie and storage key the site uses", () => {
  const names = ar.legal.cookies.sections.flatMap((s) => s.table?.rows.map((row) => row[0]) ?? []);
  expect(names).toEqual(["mq_session", "mq_locale", "mq:contact-draft", "mq:pitch-draft"]);
});
