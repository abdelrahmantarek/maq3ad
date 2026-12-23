/** The same rules the server applies; codes are looked up in the dictionary. */

export type FieldProblem =
  | "required"
  | "nameTooLong"
  | "emailInvalid"
  | "emailDemoOnly"
  | "phoneInvalid"
  | "passwordTooShort"
  | "passwordTooLong"
  | "passwordNeedsLetter"
  | "passwordNeedsDigit"
  | "passwordMismatch"
  | "termsRequired"
  | "transferRequired";

export const limits = { name: 100, email: 254, passwordMin: 8, passwordMax: 128 } as const;

export function cleanText(value: string): string {
  return value.normalize("NFC").replace(/\s+/g, " ").trim();
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function checkName(value: string): FieldProblem | null {
  const name = cleanText(value);
  if (!name) return "required";
  return name.length > limits.name ? "nameTooLong" : null;
}

/** Domains nobody can own (RFC 2606): the only ones a demo deployment stores. */
export function isReservedEmail(value: string): boolean {
  const domain = normalizeEmail(value).split("@")[1] ?? "";
  return /^example\.(com|org|net)$/.test(domain) || /(^|\.)test$/.test(domain);
}

export function checkEmail(value: string, options: { demo?: boolean } = {}): FieldProblem | null {
  const email = normalizeEmail(value);
  if (!email) return "required";
  if (email.length > limits.email || !/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email)) return "emailInvalid";
  if (options.demo && !isReservedEmail(email)) return "emailDemoOnly";
  return null;
}

export function checkNewPassword(value: string): FieldProblem | null {
  if (!value) return "required";
  if (value.length < limits.passwordMin) return "passwordTooShort";
  if (value.length > limits.passwordMax) return "passwordTooLong";
  if (!/\p{L}/u.test(value)) return "passwordNeedsLetter";
  if (!/\p{Nd}/u.test(value)) return "passwordNeedsDigit";
  return null;
}

/** Turns Arabic-Indic and Persian digits into 0-9. */
export function toLatinDigits(value: string): string {
  return value.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) & 0xf));
}

/**
 * E.164 from the ways people write a number in Egypt ("0100 123 4567", "0020 100…",
 * "+20 100…") or any full international number; null when it is neither.
 */
export function normalizePhone(value: string): string | null {
  const compact = toLatinDigits(value).replace(/[\s().\-\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "");
  if (!/^\+?\d+$/.test(compact)) return null;
  let digits = compact;
  if (digits.startsWith("00")) digits = `+${digits.slice(2)}`;
  if (/^01[0125]\d{8}$/.test(digits)) return `+20${digits.slice(1)}`;
  if (/^20(1[0125]\d{8})$/.test(digits)) return `+${digits}`;
  if (digits.startsWith("+20")) return /^\+201[0125]\d{8}$/.test(digits) ? digits : null;
  return /^\+[1-9]\d{7,14}$/.test(digits) ? digits : null;
}

/** The phone is optional everywhere it is asked for in the account. */
export function checkOptionalPhone(value: string): FieldProblem | null {
  if (!value.trim()) return null;
  return normalizePhone(value) ? null : "phoneInvalid";
}
