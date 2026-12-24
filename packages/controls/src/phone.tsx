"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { callingCodes, countries } from "./countries";
import { Flag, hasFirstFlag, loadFlags, useFlags } from "./flags";
import { UpDownIcon } from "./icons";
import { joinPhone, loadPhoneRules, nationalForm, onPhoneRules, splitPhone, typedPhone } from "./phone-rules";
import { usePicker, type PickerItem, type PickerLabels } from "./picker";
import { searchKey } from "./search";

export type PhoneLabels = PickerLabels & {
  /** Names the button that shows the country and heads the list of countries. */
  country: string;
  /** Under that heading, on a phone. */
  countryHint?: string;
};

export type PhoneControlProps = {
  id?: string;
  /** Names the number's box, which helps the browser offer a saved number. */
  name?: string;
  /** The field's text: the calling code, a space, and the number as typed ("+966 050 123 4567"). */
  value: string;
  onChange: (value: string) => void;
  /** The keyboard left the number's box. */
  onBlur?: () => void;
  /** Language of the country names. */
  locale: string;
  /** The country of a number that names none. */
  defaultCountry?: string;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  /** Left out, the two home countries show the shape of their mobile numbers. */
  placeholder?: string;
  autoComplete?: string;
  maxLength?: number;
  /** Classes of the number's box. */
  className?: string;
  /** Classes of the button that shows the country. */
  countryClassName?: string;
  rootClassName?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean | "true" | "false";
  labels: PhoneLabels;
};

/** The countries most numbers here belong to come first. */
const first = ["SA", "EG"];
const rank = (country: string) => {
  const index = first.indexOf(country);
  return index < 0 ? first.length : index;
};

/** The shape of a mobile number, never a number somebody may own. */
const shapes: Readonly<Record<string, string>> = { SA: "05X XXX XXXX", EG: "01X XXXX XXXX" };

/** Names the browser's own list gives differently from what people here call the place. */
const fixedNames: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  ar: { PS: "فلسطين" },
  en: { PS: "Palestine" },
};

function namesIn(locale: string): (country: string) => string {
  const fixed = fixedNames[locale.split("-")[0] ?? locale];
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames([locale], { type: "region" });
  } catch {
    names = null;
  }
  return (country) => {
    try {
      return fixed?.[country] ?? names?.of(country) ?? country;
    } catch {
      return country;
    }
  };
}

/**
 * A phone number with its country: a button with the flag and the calling code, then the
 * number as it is written inside that country. Left to right in every language. The list of
 * countries is searched by name in Arabic and English and by code.
 */
export function PhoneControl({
  id,
  name,
  value,
  onChange,
  onBlur,
  locale,
  defaultCountry = "SA",
  disabled = false,
  readOnly = false,
  required,
  placeholder,
  autoComplete = "tel",
  maxLength = 40,
  className,
  countryClassName,
  rootClassName,
  labels,
  ...aria
}: PhoneControlProps) {
  const group = useRef<HTMLSpanElement | null>(null);
  const button = useRef<HTMLButtonElement | null>(null);
  const input = useRef<HTMLInputElement | null>(null);
  /** The country chosen by hand, kept while the box is empty. */
  const [picked, setPicked] = useState(defaultCountry);
  const [listed, setListed] = useState(false);
  /** Between the first key and leaving the box, the number stays exactly as it is typed. */
  const [typing, setTyping] = useState(false);
  const flags = useFlags();

  const { country, national: typed } = splitPhone(value, picked);
  const code = callingCodes[country] ?? "";
  // A number nobody is typing reads the way its country writes it, wherever it came from: an
  // account that holds it, or the box itself, left before the numbering plans had arrived. Read
  // as a snapshot, so that their arrival draws the number again.
  const readTidy = () => {
    const tidy = typing ? null : nationalForm(value, country);
    return tidy && callingCodes[tidy.country] === code ? tidy.national : typed;
  };
  const national = useSyncExternalStore(onPhoneRules, readTidy, readTidy);

  useEffect(() => {
    void loadPhoneRules();
  }, []);
  useEffect(() => {
    if (listed || !hasFirstFlag(country)) loadFlags();
  }, [listed, country]);

  const items = useMemo<PickerItem[]>(() => {
    if (!listed) return [];
    const local = namesIn(locale);
    const arabic = namesIn("ar");
    const english = namesIn("en");
    const order = new Intl.Collator(locale);
    return countries
      .map((item) => {
        const label = local(item);
        const dial = callingCodes[item];
        return {
          value: item,
          label,
          key: searchKey(`${label} ${arabic(item)} ${english(item)} ${item} +${dial} 00${dial}`),
          before: <Flag country={item} flags={flags} />,
          after: (
            <span className="mqc-dial" dir="ltr">
              +{dial}
            </span>
          ),
        };
      })
      .sort((a, b) => rank(a.value) - rank(b.value) || order.compare(a.label, b.label));
  }, [listed, locale, flags]);

  const picker = usePicker({
    items,
    value: country,
    onChoose(next) {
      setPicked(next);
      onChange(joinPhone(next, national));
    },
    trigger: button,
    anchor: group,
    after: input,
    title: labels.country,
    description: labels.countryHint,
    labels,
    searchable: true,
    disabled: disabled || readOnly,
    width: 352,
    tall: true,
    tick: "end",
  });

  return (
    <span className={rootClassName ? `mqc-root ${rootClassName}` : "mqc-root"}>
      <span ref={group} className="mqc-phone" dir="ltr">
        <button
          ref={button}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={picker.open}
          aria-controls={picker.open ? picker.listId : undefined}
          aria-label={`${labels.country}: ${namesIn(locale)(country)} +${code}`}
          // The country's name comes from the browser, whose list may differ from the server's.
          suppressHydrationWarning
          disabled={disabled || readOnly}
          className={countryClassName ? `mqc-country ${countryClassName}` : "mqc-country"}
          onClick={() => {
            setListed(true);
            picker.toggle();
          }}
          onKeyDown={(event) => {
            setListed(true);
            picker.onTriggerKey(event);
          }}
          onBlur={picker.onBlur}
        >
          <Flag country={country} flags={flags} />
          <span className="mqc-dial">+{code}</span>
          <UpDownIcon className="mqc-chevron" />
        </button>
        <input
          {...aria}
          ref={input}
          id={id}
          name={name}
          type="tel"
          inputMode="tel"
          dir="ltr"
          autoComplete={autoComplete}
          maxLength={maxLength}
          placeholder={placeholder ?? shapes[country]}
          disabled={disabled}
          readOnly={readOnly}
          required={required}
          className={className ? `mqc-number ${className}` : "mqc-number"}
          value={national}
          onChange={(event) => {
            const next = typedPhone(event.target.value, country);
            setTyping(true);
            setPicked(next.country);
            onChange(joinPhone(next.country, next.national));
          }}
          onBlur={() => {
            // Written as the country writes it, once the number is whole. A box that was only
            // passed through keeps the text it was given.
            const tidy = typing ? nationalForm(value, country) : null;
            setTyping(false);
            const text = tidy ? joinPhone(tidy.country, tidy.national) : value;
            if (tidy && text !== value) {
              setPicked(tidy.country);
              onChange(text);
            }
            onBlur?.();
          }}
        />
      </span>
      {picker.element}
    </span>
  );
}
