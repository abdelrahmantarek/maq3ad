const easternDigits = /[٠-٩۰-۹]/g;

/** Arabic-Indic and Persian digits, as typed on an Arabic keyboard, turned into 0-9. */
export function toLatinDigits(value: string): string {
  return value.replace(easternDigits, (digit) => {
    const code = digit.charCodeAt(0);
    return String(code - (code >= 0x06f0 ? 0x06f0 : 0x0660));
  });
}

/**
 * What a search compares: no case, no accents, no Arabic vowel marks or stretching, one
 * spelling for the letters people type either way (أ إ آ as ا, ة as ه, ى as ي), Latin digits.
 */
export function searchKey(text: string): string {
  return toLatinDigits(text)
    .normalize("NFKD")
    .replace(/[\p{M}\u0640]/gu, "")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Every word of the query is somewhere in the key (already passed through `searchKey`). */
export function searchMatches(key: string, query: string): boolean {
  const words = searchKey(query).split(" ").filter(Boolean);
  return words.every((word) => key.includes(word));
}
