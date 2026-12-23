const arabicDigits = /[٠-٩۰-۹]/g;

/** Arabic-Indic and Persian digits as typed on an Arabic keyboard, turned into 0-9. */
export function toLatinDigits(value: string): string {
  return value.replace(arabicDigits, (digit) => {
    const code = digit.charCodeAt(0);
    return String(code - (code >= 0x06f0 ? 0x06f0 : 0x0660));
  });
}

/**
 * Accepts the ways people write a number (01012345678, 0020…, +20 10 1234 5678, Arabic
 * digits, spaces and dashes) and returns E.164, or null when it cannot be a phone number.
 * A number without a country code is taken as Egyptian.
 */
export function normalizePhone(input: string): string | null {
  const cleaned = toLatinDigits(input).replace(/[\s().\-\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "");
  if (!/^\+?\d+$/.test(cleaned)) return null;
  let digits: string;
  if (cleaned.startsWith("+")) digits = cleaned.slice(1);
  else if (cleaned.startsWith("00")) digits = cleaned.slice(2);
  else if (/^01\d{9}$/.test(cleaned)) digits = `20${cleaned.slice(1)}`;
  else if (/^1[0125]\d{8}$/.test(cleaned)) digits = `20${cleaned}`;
  else return null;
  if (digits.startsWith("20")) return /^20(1[0125]\d{8}|[2-9]\d{7,8})$/.test(digits) ? `+${digits}` : null;
  return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : null;
}

/** +201012345678 → "+20 101 234 5678". Show it inside <bdi dir="ltr">. */
export function formatPhone(e164: string): string {
  const egyptian = /^\+20(1\d{2})(\d{3})(\d{4})$/.exec(e164);
  if (egyptian) return `+20 ${egyptian[1]} ${egyptian[2]} ${egyptian[3]}`;
  return e164;
}
