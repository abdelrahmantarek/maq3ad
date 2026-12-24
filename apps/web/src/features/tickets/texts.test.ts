import { expect, it } from "vitest";
import ar from "@/i18n/ar/tickets";
import en from "@/i18n/en/tickets";

const sentences = (value: unknown): string[] =>
  typeof value === "string" ? [value] : Object.values(value as object).flatMap(sentences);

// No payment provider is connected: a booking is confirmed or cancelled, and no text may say
// that money was taken or sent back. The refund policy may be stated as a policy.
it.each([
  ["ar", ar, /تجريب|خيالي|دُفع|ادفع|تدفع|خُصم|يُخصم|أُعيد|رُد |سيُرد|المسترد/],
  ["en", en, /\b(demo|sample|fictional|pay|paid|charged|refunded|get back)\b/i],
] as const)("the %s texts speak of confirming, not of money that moved", (_, texts, wrong) => {
  expect(sentences(texts).filter((text) => wrong.test(text))).toEqual([]);
});
