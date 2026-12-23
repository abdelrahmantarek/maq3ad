import { ar } from './ar';
import { en } from './en';

export type Lang = 'ar' | 'en';
export type Localized = Record<Lang, string>;
export type MessageKey = keyof typeof ar;

const dictionaries: Record<Lang, typeof ar> = { ar, en };
const locales: Record<Lang, string> = { ar: 'ar-EG', en: 'en-GB' };

/** Building an Intl formatter is far slower than using one, so each is kept. */
const numberFormats = new Map<string, Intl.NumberFormat>();
function numberFormat(locale: string, options: Intl.NumberFormatOptions = {}): Intl.NumberFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let format = numberFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(locale, options);
    numberFormats.set(key, format);
  }
  return format;
}

/** Everything the picker says and how it writes numbers, in one language. */
export interface I18n {
  lang: Lang;
  dir: 'rtl' | 'ltr';
  t(key: MessageKey, params?: Record<string, string | number>): string;
  /**
   * An amount in the smallest unit; whole amounts drop the decimals. The Arabic symbol
   * loses its final dot, so a price can end a sentence.
   */
  money(minor: number): string;
  number(n: number): string;
  /** Plain digits without grouping, for labels such as block 107. */
  label(text: string): string;
  /** An instant as the clocks at the stadium show it. */
  dateTime(iso: string): string;
}

export function createI18n(lang: Lang, currency: string, timeZone: string): I18n {
  const locale = locales[lang];
  return {
    lang,
    dir: lang === 'ar' ? 'rtl' : 'ltr',
    t(key, params) {
      let text = dictionaries[lang][key];
      if (params) {
        for (const [name, value] of Object.entries(params)) text = text.replace(`{${name}}`, String(value));
      }
      return text;
    },
    money(minor) {
      const digits = minor % 100 === 0 ? 0 : 2;
      const text = numberFormat(locale, {
        style: 'currency',
        currency,
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }).format(minor / 100);
      return lang === 'ar' ? text.replace(/(\p{L}\.\p{L})\./u, '$1') : text;
    },
    number: (n) => numberFormat(locale).format(n),
    label: (text) => (/^\d+$/.test(text) ? numberFormat(locale, { useGrouping: false }).format(Number(text)) : text),
    dateTime: (iso) =>
      new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeStyle: 'short', timeZone }).format(new Date(iso)),
  };
}
