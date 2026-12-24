import { callingCodes, leadingCode } from "./countries";
import { toLatinDigits } from "./search";

export { toLatinDigits } from "./search";
export { callingCodes, countries, leadingCode } from "./countries";

type Rules = typeof import("libphonenumber-js/min");
type Country = import("libphonenumber-js/min").CountryCode;

let rules: Rules | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

/**
 * Loads the numbering plans of every country, once and only where a phone number is typed.
 * Until they are there a number is checked by its length alone.
 */
export function loadPhoneRules(): Promise<void> {
  loading ??= import("libphonenumber-js/min").then(
    (module) => {
      rules = module;
      for (const listener of listeners) listener();
    },
    () => {
      // Offline or a failed request: the next field that needs them asks again.
      loading = null;
    },
  );
  return loading;
}

export const phoneRulesLoaded = (): boolean => rules !== null;

export function onPhoneRules(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const separators = /[\s().\-\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
/** What the server stores: a plus sign and 8 to 15 digits. */
const stored = /^\+[1-9]\d{7,14}$/;
/**
 * The two home countries are checked more closely than by a possible length, with or without
 * the numbering plans: a Saudi mobile has exactly nine digits, an Egyptian one exactly ten.
 * A Saudi number is a mobile (5), a land line with its area code (11 to 17), a free or shared
 * number (8) or a unified one (9): an Egyptian mobile typed under the Saudi code is none of them.
 */
const home: Readonly<Record<string, RegExp>> = {
  "966": /^\+966(5\d{8}|1[1-7]\d{7}|8\d{8,9}|9\d{8})$/,
  "20": /^\+20(1[0125]\d{8}|[2-9]\d{7,8})$/,
};
/** Plans that keep the leading zero when the number is written with the country's code. */
const keepsZero = new Set(["39", "378", "225", "242"]);

export type PhoneParts = { country: string; national: string };

/**
 * The text a phone field keeps: the calling code of the chosen country, a space, and the
 * number exactly as it was typed ("+966 050 123 4567"). Nothing typed is the empty text.
 */
export function joinPhone(country: string, national: string): string {
  const code = callingCodes[country];
  return national && code ? `+${code} ${national}` : national;
}

/**
 * The opposite of `joinPhone`, also for a number from elsewhere ("+201012345678"). The country
 * stays `current` when its code fits, so a choice between countries that share a code is kept.
 */
export function splitPhone(value: string, current: string): PhoneParts {
  if (!value.startsWith("+")) return { country: current, national: value };
  const rest = value.slice(1);
  const own = callingCodes[current];
  if (own && rest.startsWith(own)) return { country: current, national: rest.slice(own.length).replace(/^ /, "") };
  const found = leadingCode(/^\d*/.exec(rest)?.[0] ?? "");
  return found
    ? { country: found.country, national: rest.slice(found.code.length).replace(/^ /, "") }
    : { country: current, national: value };
}

/**
 * What typing or pasting into the number's box means. A number that begins with + or 00
 * brings its own country, and the code leaves the box as soon as it is complete.
 */
export function typedPhone(text: string, country: string): PhoneParts {
  const typed = toLatinDigits(text);
  const prefix = /^\s*(\+|00)/.exec(typed);
  if (prefix) {
    const rest = typed.slice(prefix[0].length);
    const found = leadingCode(rest.replace(/\D/g, ""));
    if (found) {
      let index = 0;
      for (let seen = 0; index < rest.length && seen < found.code.length; index += 1) {
        if (/\d/.test(rest.charAt(index))) seen += 1;
      }
      return {
        country: callingCodes[country] === found.code ? country : found.country,
        national: rest.slice(index).replace(/^[\s.\-]+/, ""),
      };
    }
  }
  return { country, national: typed };
}

/** Without the numbering plans: the code, and the number without the zero written inside the country. */
function roughly(candidate: string, country: string): string | null {
  let code: string | undefined;
  let national: string;
  if (candidate.startsWith("+")) {
    const found = leadingCode(candidate.slice(1));
    if (!found) return null;
    code = found.code;
    national = candidate.slice(1 + code.length);
  } else {
    code = callingCodes[country];
    national = candidate;
  }
  if (!code) return null;
  if (national.startsWith("0") && !keepsZero.has(code)) national = national.slice(1);
  return `+${code}${national}`;
}

/**
 * Accepts the ways people write a number (the field's own text, +966 50 123 4567, 00966…,
 * Arabic digits, spaces and dashes) and returns E.164, or null when it cannot be a phone
 * number. A number without a country code belongs to `country`.
 */
export function toE164(value: string, country: string): string | null {
  const text = toLatinDigits(value).replace(separators, "");
  const candidate = text.startsWith("00") ? `+${text.slice(2)}` : text;
  if (!/^\+?\d+$/.test(candidate)) return null;
  let number: string | null;
  if (rules) {
    const parsed = rules.parsePhoneNumberFromString(candidate, country as Country);
    number = parsed?.isPossible() ? parsed.number : null;
  } else {
    number = roughly(candidate, country);
  }
  if (!number || !stored.test(number)) return null;
  const strict = home[leadingCode(number.slice(1))?.code ?? ""];
  return strict && !strict.test(number) ? null : number;
}

/** Mobiles of the two home countries, written as their numbering plans write them. */
function homeMobile(e164: string): PhoneParts | null {
  const saudi = /^\+966(5\d)(\d{3})(\d{4})$/.exec(e164);
  if (saudi) return { country: "SA", national: `0${saudi[1]} ${saudi[2]} ${saudi[3]}` };
  const egypt = /^\+20(1\d)(\d{8})$/.exec(e164);
  return egypt ? { country: "EG", national: `0${egypt[1]} ${egypt[2]}` } : null;
}

/**
 * How the country itself writes the number ("050 123 4567"), and the country the number
 * really belongs to among those that share a code. Null when the number is not complete and,
 * until the numbering plans are there, for anything but a mobile of the two home countries.
 */
export function nationalForm(value: string, country: string): PhoneParts | null {
  // A number that is refused stays as it was typed, so that what is wrong with it can be seen.
  const e164 = toE164(value, country);
  if (!e164) return null;
  if (!rules) return homeMobile(e164);
  const text = toLatinDigits(value).replace(separators, "");
  if (!/^\+?\d+$/.test(text)) return null;
  const parsed = rules.parsePhoneNumberFromString(text, country as Country);
  if (!parsed?.isPossible()) return null;
  // A number no country of its code owns (a made-up one) stays with the code it was given.
  const code = String(parsed.countryCallingCode);
  const fallback = callingCodes[country] === code ? country : (leadingCode(code)?.country ?? country);
  return { country: parsed.country ?? fallback, national: parsed.formatNational() };
}

/** +966501234567 → "+966 50 123 4567". Show it inside <bdi dir="ltr">. */
export function displayPhone(e164: string): string {
  const egypt = /^\+20(1\d{2})(\d{3})(\d{4})$/.exec(e164);
  if (egypt) return `+20 ${egypt[1]} ${egypt[2]} ${egypt[3]}`;
  const saudi = /^\+966(5\d)(\d{3})(\d{4})$/.exec(e164);
  if (saudi) return `+966 ${saudi[1]} ${saudi[2]} ${saudi[3]}`;
  const found = e164.startsWith("+") ? leadingCode(e164.slice(1)) : null;
  return found ? `+${found.code} ${e164.slice(1 + found.code.length)}` : e164;
}
