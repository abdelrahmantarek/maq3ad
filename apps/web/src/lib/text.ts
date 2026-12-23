import { formatLocale, type Locale } from "@/i18n/config";

export type TextValues = Record<string, string | number>;

/** Fills `{name}` placeholders: fill("Page {page}", { page: 2 }). Unknown names stay visible. */
export function fill(template: string, values: TextValues): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) =>
    key in values ? String(values[key]) : whole,
  );
}

/** Splits a template around its placeholders, for text that contains links or prices. */
export function splitTemplate(template: string): ({ text: string } | { slot: string })[] {
  return template
    .split(/(\{\w+\})/g)
    .filter((part) => part !== "")
    .map((part) => (/^\{\w+\}$/.test(part) ? { slot: part.slice(1, -1) } : { text: part }));
}

/** Every form a noun may need; Arabic uses all six, English only `one` and `other`. */
export type PluralForms = { zero?: string; one?: string; two?: string; few?: string; many?: string; other: string };

/** plural("ar", 3, { one: "مقعد واحد", two: "مقعدان", few: "{n} مقاعد", other: "{n} مقعدًا" }) */
export function plural(locale: Locale, n: number, forms: PluralForms): string {
  const rule = new Intl.PluralRules(formatLocale[locale]).select(n);
  const template = forms[rule] ?? forms.other;
  return fill(template, { n: new Intl.NumberFormat(formatLocale[locale]).format(n) });
}
