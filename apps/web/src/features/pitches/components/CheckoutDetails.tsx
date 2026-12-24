"use client";

import { useRef, useState, type FormEvent } from "react";
import { CancellationNotice } from "@/components/booking/cancellation-notice";
import { ConsentCheckbox, useConsentForm } from "@/components/booking/consent-checkbox";
import { ContactFields, useContactForm } from "@/components/booking/contact-fields";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { isApiError } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { useSession } from "@/lib/session";
import { fill, plural } from "@/lib/text";
import { pitchesApi, type CheckoutInput, type PitchBooking } from "../api";
import { readDraft, writeDraft, type ExtrasDraft } from "../domain/draft";
import { useIntent, withSession } from "../hooks/use-intent";
import { usePreviousContact } from "../hooks/use-previous-contact";
import { useProblemText } from "../hooks/use-problem-text";

const noteLimit = 200;

/** Contact details, the few extras, the cancellation terms and the consent. */
export function CheckoutDetails({
  booking,
  onSaved,
  onStale,
}: {
  booking: PitchBooking;
  onSaved: (booking: PitchBooking) => void;
  /** The booking is no longer what this form thought it was. */
  onStale: () => void;
}) {
  const locale = useLocale();
  const t = useMessages("pitches");
  const shared = useMessages("common");
  const { demo } = useSession();
  usePreviousContact();
  const contact = useContactForm();
  const consent = useConsentForm();
  const problemText = useProblemText();
  const { busy, run } = useIntent();
  // This form only ever renders after the booking was fetched, so in the browser.
  const [extras, setExtras] = useState<ExtrasDraft>(() => readDraft(booking.id));
  const [problem, setProblem] = useState<string | null>(null);
  const noteField = useRef<HTMLTextAreaElement>(null);

  const note = extras.note.trim();
  const noteError =
    note.length > noteLimit ? fill(t.checkout.noteTooLong, { max: formatNumber(noteLimit, locale) }) : null;

  function change(next: Partial<ExtrasDraft>) {
    const draft = { ...extras, ...next };
    setExtras(draft);
    // The demo says notes are not saved, so not even this tab keeps them.
    writeDraft(booking.id, demo ? { ...draft, note: "" } : draft);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setProblem(null);
    // Everything that is wrong shows at once. From the last to the first, so that the focus
    // each check gives ends up on the first mistake.
    const acceptance = consent.validate();
    if (noteError) noteField.current?.focus();
    const person = contact.validate();
    if (!person || noteError || !acceptance) return;

    const input: Omit<CheckoutInput, "requestId"> = {
      contact: person,
      ...(extras.players ? { players: extras.players } : {}),
      ...(note ? { note } : {}),
      acceptance,
    };
    try {
      const saved = await run("checkout", input, (requestId) =>
        withSession(() => pitchesApi.checkoutBooking(booking.id, { ...input, requestId })),
      );
      if (!saved) return;
      contact.clear();
      writeDraft(booking.id, null);
      onSaved(saved);
    } catch (error) {
      if (consent.handleError(error)) return;
      contact.showServerErrors(error);
      setProblem(problemText(error));
      if (isApiError(error, "booking_not_payable") || isApiError(error, "not_found")) onStale();
    }
  }

  return (
    <form noValidate onSubmit={submit} className="grid content-start gap-7">
      <section className="grid gap-4">
        <h2 className="text-xl">{shared.contact.title}</h2>
        <ContactFields form={contact} />
      </section>

      <section className="grid gap-4">
        <h2 className="text-xl">{t.checkout.extras}</h2>
        <Select
          name="players"
          label={t.checkout.players}
          optional
          value={extras.players ?? ""}
          onChange={(event) => change({ players: Number(event.target.value) || null })}
        >
          <option value="">{t.checkout.playersAny}</option>
          {Array.from({ length: booking.pitch.players }, (_, index) => (
            <option key={index} value={index + 1}>
              {plural(locale, index + 1, t.playersCount)}
            </option>
          ))}
        </Select>
        <Textarea
          ref={noteField}
          name="note"
          label={t.checkout.note}
          optional
          value={extras.note}
          onChange={(event) => change({ note: event.target.value })}
          error={noteError}
          hint={
            <span className="flex flex-wrap justify-between gap-x-4">
              <span>
                {t.checkout.noteHint}
                {demo ? ` ${t.checkout.noteDemo}` : null}
              </span>
              <span className="tabular-nums">
                {fill(t.checkout.noteCount, {
                  used: formatNumber(note.length, locale),
                  max: formatNumber(noteLimit, locale),
                })}
              </span>
            </span>
          }
        />
      </section>

      <section className="grid gap-4">
        <CancellationNotice
          kind="pitch"
          totalMinor={booking.pricing.totalMinor}
          currency={booking.pricing.currency}
          deadline={booking.cancelDeadlineAt}
          timeZone={booking.timeZone}
          cancellable={booking.cancellableAfterPayment}
        />
        <ConsentCheckbox form={consent} />
        {problem ? (
          <Notice tone="danger" live>
            {problem}
          </Notice>
        ) : null}
        <Button type="submit" size="lg" block busy={busy !== null}>
          {busy ? t.checkout.saving : t.checkout.toPayment}
        </Button>
      </section>
    </form>
  );
}
