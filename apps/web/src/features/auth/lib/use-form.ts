"use client";

import { useId, useLayoutEffect, useState } from "react";
import { useErrorText } from "@/components/ui/error-state";
import { ApiError } from "@/lib/api";
import { useMessages } from "@/lib/messages";
import { afterPress } from "@/lib/press";
import type { FieldProblem } from "../domain/validation";

type Checks<F extends string> = Record<F, (values: Record<F, string>) => FieldProblem | null>;

export type FieldBinding = {
  id: string;
  name: string;
  value: string;
  error: string | null;
  onChange: (event: { target: { value: string } }) => void;
  onBlur: () => void;
};

export type Form<F extends string> = {
  values: Record<F, string>;
  busy: boolean;
  /** What went wrong with the whole form, for a notice above the button. */
  failure: { error: unknown; text: string } | null;
  field: (name: F) => FieldBinding;
  fill: (values: Partial<Record<F, string>>) => void;
  /** For the form, and for a button that lives outside it. */
  onSubmit: (event: { preventDefault(): void }) => void;
};

/**
 * State of the small account forms. A field is checked when the visitor leaves it with
 * something in it and again on submit, where the focus goes to the first mistake; a shown
 * mistake disappears as soon as it is fixed. Everything typed is forgotten when the page is
 * left, because the router keeps left pages (and their passwords) in memory.
 */
export function useForm<F extends string>({
  initial,
  checks,
  submit,
  blame,
  alsoCheck,
}: {
  initial: Record<F, string>;
  checks: Checks<F>;
  /** Resolve with `"stay"` to keep the button busy because the page is changing. */
  submit: (values: Record<F, string>) => Promise<"stay" | void>;
  /** The field a refusal of the whole form is about, such as a wrong password. */
  blame?: (error: unknown) => F | null;
  /**
   * Shows what is wrong below the fields, such as an empty consent, so that every mistake of
   * the form is seen at once. False stops the form; the focus still goes to the first field.
   */
  alsoCheck?: () => boolean;
}): Form<F> {
  const id = useId();
  const t = useMessages("auth").problems;
  const errorText = useErrorText();
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Partial<Record<F, string | null>>>({});
  const [failure, setFailure] = useState<Form<F>["failure"]>(null);
  const [busy, setBusy] = useState(false);
  const names = Object.keys(checks) as F[];
  const [blank] = useState(initial);

  useLayoutEffect(
    () => () => {
      setValues(blank);
      setErrors({});
      setFailure(null);
      setBusy(false);
    },
    [blank],
  );

  const problemOf = (name: F, from: Record<F, string>) => {
    const problem = checks[name](from);
    return problem ? t[problem] : null;
  };
  function focus(name: F): void {
    const input = document.getElementById(`${id}-${name}`);
    input?.focus({ preventScroll: true });
    // Once the message is there: it stands under the field and must be seen with it.
    requestAnimationFrame(() => input?.scrollIntoView({ block: "center" }));
  }

  async function run() {
    setBusy(true);
    setFailure(null);
    try {
      if ((await submit(values)) === "stay") return;
    } catch (error) {
      const found: Partial<Record<F, string>> = {};
      for (const field of error instanceof ApiError ? error.fieldErrors : []) {
        const name = names.find((known) => known === field.field.split(".").pop());
        if (!name) continue;
        const known = (t as Record<string, string>)[field.code];
        const message = known ?? field.message;
        if (message) found[name] = message;
      }
      const first = names.find((name) => found[name]);
      if (first) {
        setErrors(found);
        focus(first);
      } else {
        setFailure({ error, text: errorText(error) });
        const blamed = blame?.(error);
        if (blamed) focus(blamed);
      }
    }
    setBusy(false);
  }

  return {
    values,
    busy,
    failure,
    field: (name) => ({
      id: `${id}-${name}`,
      name,
      value: values[name],
      error: errors[name] ?? null,
      onChange(event) {
        const next = { ...values, [name]: event.target.value };
        setValues(next);
        if (errors[name]) setErrors({ ...errors, [name]: problemOf(name, next) });
        // The refusal was about what stood here, not about what is being typed now.
        if (failure && blame?.(failure.error) === name) setFailure(null);
      },
      onBlur() {
        if (!values[name]) return;
        const problem = problemOf(name, values);
        // Not under a button that is being pressed: the message would move it away from the click.
        afterPress(() => setErrors((shown) => ({ ...shown, [name]: problem })));
      },
    }),
    fill(next) {
      setValues({ ...values, ...next });
      setErrors({});
    },
    onSubmit(event) {
      event.preventDefault();
      if (busy) return;
      const found = Object.fromEntries(names.map((name) => [name, problemOf(name, values)])) as Record<F, string | null>;
      setErrors(found);
      const first = names.find((name) => found[name]);
      const rest = alsoCheck?.() ?? true;
      if (first) focus(first);
      else if (rest) void run();
    },
  };
}
