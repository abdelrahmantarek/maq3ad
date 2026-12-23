/** The same rules the server applies; codes are looked up in the dictionary. */
import { normalizePhone } from "@/lib/phone";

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
  | "passwordMismatch";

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

/** The phone is optional everywhere it is asked for in the account. */
export function checkOptionalPhone(value: string): FieldProblem | null {
  if (!value.trim()) return null;
  return normalizePhone(value) ? null : "phoneInvalid";
}
