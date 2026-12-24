"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Checkbox } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { RichText } from "@/components/ui/rich-text";
import { isApiError } from "@/lib/api/problem";
import { countryName } from "@/lib/format";
import { TERMS_VERSION } from "@/lib/legal";
import { useLocale, useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { useSession, type Acceptance } from "@/lib/session";
import { fill } from "@/lib/text";

export type ConsentForm = {
  /** Prefix of the boxes' ids. */
  id: string;
  terms: boolean;
  transfer: boolean;
  /** The server asks for the separate consent to store data outside Saudi Arabia. */
  transferNeeded: boolean;
  country: string;
  showErrors: boolean;
  outdated: boolean;
  setTerms: (checked: boolean) => void;
  setTransfer: (checked: boolean) => void;
  /** The `acceptance` to send, or null after pointing at the box that is still empty. */
  validate: () => Acceptance | null;
  /** Shows the "terms have changed" notice for `terms_outdated`; returns whether it was that. */
  handleError: (error: unknown) => boolean;
};

/** The state behind <ConsentCheckbox>: registration and both checkouts use it. Always starts empty. */
export function useConsentForm(): ConsentForm {
  const { legal } = useSession();
  const [terms, setTerms] = useState(false);
  const [transfer, setTransfer] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [outdated, setOutdated] = useState(false);
  const id = useId();
  const transferNeeded = legal.transferConsentRequired;

  return {
    id,
    terms,
    transfer,
    transferNeeded,
    country: legal.dataCountry,
    showErrors,
    outdated,
    setTerms,
    setTransfer,
    validate() {
      setShowErrors(true);
      const empty = !terms ? "terms" : transferNeeded && !transfer ? "transfer" : null;
      if (empty) {
        document.getElementById(`${id}-${empty}`)?.focus();
        return null;
      }
      return { terms: true, termsVersion: TERMS_VERSION, ...(transferNeeded ? { dataTransfer: true } : {}) };
    },
    handleError(error) {
      if (!isApiError(error, "terms_outdated")) return false;
      setTerms(false);
      setOutdated(true);
      return true;
    },
  };
}

/**
 * One empty box for the terms, the cancellation policy and being 18 or older, and a second
 * one for storing data abroad when the server needs it. Pass it `useConsentForm()`.
 */
export function ConsentCheckbox({ form }: { form: ConsentForm }) {
  const t = useMessages("common").consent;
  const locale = useLocale();
  return (
    <div className="grid gap-1">
      {form.outdated ? (
        <Notice tone="warn" live>
          {t.outdated}
        </Notice>
      ) : null}
      <Checkbox
        id={`${form.id}-terms`}
        name="terms"
        checked={form.terms}
        onChange={(event) => form.setTerms(event.target.checked)}
        error={form.showErrors && !form.terms ? t.termsRequired : null}
        label={
          <RichText
            text={t.terms}
            values={{
              terms: (
                <Link className="link" href={localePath(locale, "/terms")} target="_blank">
                  {t.termsLink}
                </Link>
              ),
              cancellation: (
                <Link className="link" href={localePath(locale, "/cancellation")} target="_blank">
                  {t.cancellationLink}
                </Link>
              ),
            }}
          />
        }
      />
      {form.transferNeeded ? (
        <Checkbox
          id={`${form.id}-transfer`}
          name="dataTransfer"
          checked={form.transfer}
          onChange={(event) => form.setTransfer(event.target.checked)}
          error={form.showErrors && !form.transfer ? t.transferRequired : null}
          label={fill(t.transfer, { country: countryName(form.country, locale) })}
        />
      ) : null}
    </div>
  );
}
