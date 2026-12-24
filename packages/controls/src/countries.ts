import { codeCountries } from "./countries.generated";

/** Country (ISO 3166-1 alpha-2) to its calling code, without the plus sign. */
export const callingCodes: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(codeCountries).flatMap(([code, countries]) => countries.map((country) => [country, code])),
);

export const countries: readonly string[] = Object.keys(callingCodes).sort();

const longestCode = Math.max(...Object.keys(codeCountries).map((code) => code.length));

/**
 * The calling code these digits (no plus sign) start with, and the main country of that code.
 * No calling code is the beginning of another, so the first one that fits is the only one.
 */
export function leadingCode(digits: string): { code: string; country: string } | null {
  for (let length = 1; length <= Math.min(longestCode, digits.length); length += 1) {
    const code = digits.slice(0, length);
    const found = codeCountries[code];
    if (found?.[0]) return { code, country: found[0] };
  }
  return null;
}
