"use client";

/* Apart from field.tsx, so that a page without a phone field does not load the countries. */

import { PhoneControl, type PhoneControlProps } from "@maq3ad/controls/phone-field";
import { cx } from "@/lib/cx";
import { useLocale, useMessages } from "@/lib/messages";
import { control, controlBorder, FieldShell, readOnly, useField, type FieldProps } from "./field";

export type PhoneInputProps = Omit<
  PhoneControlProps,
  "labels" | "locale" | "className" | "countryClassName" | "rootClassName"
> &
  FieldProps;

/**
 * A phone number with its country. The value is one text, "+966 050 123 4567": the country's
 * code and the number as typed; `normalizePhone` turns it into what is stored.
 */
export function PhoneInput({ label, hint, error, optional, hideLabel, id: givenId, required, ...rest }: PhoneInputProps) {
  const { id, aria } = useField({ hint, error }, givenId);
  const t = useMessages("common");
  const locale = useLocale();
  const border = controlBorder(Boolean(error));
  return (
    <FieldShell {...{ id, label, hint, error, optional, hideLabel }}>
      <PhoneControl
        {...rest}
        {...aria}
        locale={locale}
        required={required ?? !optional}
        labels={{
          country: t.ui.country,
          countryHint: t.ui.countryHint,
          search: t.ui.countrySearch,
          empty: t.ui.noResults,
          close: t.actions.close,
        }}
        // Physical sides: the field reads left to right in both languages.
        countryClassName={cx(
          "min-h-10 rounded-l-control border border-r-0 bg-bg-raised pl-3 pr-2.5 text-base text-text md:min-h-12",
          "transition-[border-color,background-color] hover:bg-surface-2 disabled:opacity-60",
          border,
        )}
        className={cx(control, readOnly, border, "rounded-l-none")}
      />
    </FieldShell>
  );
}
