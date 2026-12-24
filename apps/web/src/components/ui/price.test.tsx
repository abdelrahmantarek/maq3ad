import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import ar from "@/i18n/ar";
import en from "@/i18n/en";
import { MessagesProvider } from "@/lib/messages";
import { Price } from "./price";

const dictionaries = { ar, en };
const draw = (locale: "ar" | "en", minor: number, currency?: string) =>
  renderToStaticMarkup(
    <MessagesProvider locale={locale} messages={{ common: dictionaries[locale].common }}>
      <Price minor={minor} currency={currency} locale={locale} />
    </MessagesProvider>,
  );
const spoken = (html: string) => html.replace(/<[^>]+>/g, "").replace(/\s/g, " ");

it.each([
  ["ar", 31500, "315 ريال سعودي"],
  ["en", 31500, "315 Saudi riyals"],
  ["en", 141750, "1,417.50 Saudi riyals"],
] as const)("%s: the sign stands left of the figure, and a screen reader hears the currency", (locale, minor, text) => {
  const html = draw(locale, minor);
  expect(html).toMatch(/^<bdi dir="ltr"[^>]*><svg[^>]* aria-hidden="true"/);
  expect(spoken(html)).toBe(text);
});

it("never puts the riyal's sign next to another currency", () => {
  const html = draw("en", 31500, "EUR");
  expect(html).not.toContain("<svg");
  expect(spoken(html)).toBe("€315");
});
