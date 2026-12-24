import { ar, arCounts } from './ar';
import { en, enCounts } from './en';

export type Lang = 'ar' | 'en';
export type Localized = Record<Lang, string>;
export type MessageKey = keyof typeof ar;
export type CountKey = keyof typeof arCounts;

const dictionaries: Record<Lang, typeof ar> = { ar, en };
const counts = { ar: arCounts, en: enCounts };
const plurals: Record<Lang, Intl.PluralRules> = { ar: new Intl.PluralRules('ar'), en: new Intl.PluralRules('en') };
/** The same digits in both languages, as on the rest of the site. */
const locales: Record<Lang, string> = { ar: 'ar-EG-u-nu-latn', en: 'en-GB' };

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

/**
 * The sign of the Saudi riyal, as tall as the figures next to it.
 * Drawing: "saudi-riyal" from Lucide, ISC licence (see THIRD-PARTY-NOTICES.md).
 */
const RIYAL_SIGN =
  '<svg class="sm-riyal" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
  '<path d="m20 19.5-5.5 1.2"/><path d="M14.5 4v11.22a1 1 0 0 0 1.242.97L20 15.2"/>' +
  '<path d="m2.978 19.351 5.549-1.363A2 2 0 0 0 10 16V2"/><path d="M20 10 4 13.5"/></svg>';

const escapeText = (text: string) =>
  text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c] ?? c);

/** Everything the picker says and how it writes numbers, in one language. */
export interface I18n {
  lang: Lang;
  dir: 'rtl' | 'ltr';
  t(key: MessageKey, params?: Record<string, string | number>): string;
  /** So many of something, in the form the language asks for. */
  count(key: CountKey, n: number): string;
  /**
   * An amount in the smallest unit as plain text, for places that take no markup; whole amounts
   * drop the decimals. The Arabic symbol loses its final dot, so a price can end a sentence.
   */
  money(minor: number): string;
  /**
   * The same amount as markup, for everything a visitor sees. Riyals take their sign, which
   * stands left of the figure in both languages, and their name for screen readers. Any other
   * currency is written out: the sign never stands next to an amount that is not in riyals.
   */
  price(minor: number): string;
  number(n: number): string;
  /** Plain digits without grouping, for labels such as block 107. */
  label(text: string): string;
  /** An instant as the clocks at the stadium show it. */
  dateTime(iso: string): string;
}

/** Whole amounts drop the decimals. */
const decimalsOf = (minor: number) => (minor % 100 === 0 ? 0 : 2);

export function createI18n(lang: Lang, currency: string, timeZone: string): I18n {
  const locale = locales[lang];
  const money = (minor: number) => {
    const digits = decimalsOf(minor);
    const text = numberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(minor / 100);
    return lang === 'ar' ? text.replace(/(\p{L}\.\p{L})\./u, '$1') : text;
  };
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
    count(key, n) {
      const forms: Partial<Record<Intl.LDMLPluralRule, string>> & { other: string } = counts[lang][key];
      const form = (n === 0 ? forms.zero : undefined) ?? forms[plurals[lang].select(n)] ?? forms.other;
      return form.replace('{n}', numberFormat(locale).format(n));
    },
    money,
    price(minor) {
      if (currency !== 'SAR') return escapeText(money(minor));
      const digits = decimalsOf(minor);
      const figure = numberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(
        minor / 100,
      );
      return `<bdi dir="ltr" class="sm-money">${RIYAL_SIGN}${figure}<span class="sm-said">\u00a0${dictionaries[lang].riyals}</span></bdi>`;
    },
    number: (n) => numberFormat(locale).format(n),
    label: (text) => (/^\d+$/.test(text) ? numberFormat(locale, { useGrouping: false }).format(Number(text)) : text),
    dateTime: (iso) =>
      new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeStyle: 'short', timeZone }).format(new Date(iso)),
  };
}
