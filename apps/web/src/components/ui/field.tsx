"use client";

import { PhoneControl, SelectControl, type PhoneControlProps, type SelectControlProps } from "@maq3ad/controls";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import { useLocale, useMessages } from "@/lib/messages";
import { AlertIcon, LockIcon } from "./icons";

/** What every field accepts besides its native attributes. */
export type FieldProps = {
  label: ReactNode;
  /** Help that is always visible under the field. */
  hint?: ReactNode;
  /** The problem with the current value, in words. Marks the field invalid. */
  error?: string | null;
  /** Adds "optional" next to the label. Fields are required unless they say so. */
  optional?: boolean;
  /** Keeps the label for screen readers only (a search box next to its icon). */
  hideLabel?: boolean;
};

const control =
  "w-full min-h-12 rounded-control border bg-bg-raised px-3.5 py-2.5 text-base text-text " +
  "placeholder:text-subtle transition-[border-color,background-color] " +
  "hover:border-muted disabled:opacity-60";

/* Not part of `control`: a <select> always counts as :read-only. */
const readOnly = "read-only:bg-surface-2 read-only:text-muted";

/* Physical sides: a field with dir="ltr" keeps its icons on the side of the page's language. */
const besideStart = "pl-11 rtl:pl-3.5 rtl:pr-11";
const besideEnd = "pr-11 rtl:pr-3.5 rtl:pl-11";

const controlBorder = (invalid: boolean) => (invalid ? "border-danger" : "border-line-control");

function useField({ hint, error }: Pick<FieldProps, "hint" | "error">, givenId?: string) {
  const ownId = useId();
  const id = givenId ?? ownId;
  const describedBy = cx(Boolean(hint) && `${id}-hint`, Boolean(error) && `${id}-error`) || undefined;
  return {
    id,
    aria: { id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined },
  };
}

/** A field's error, announced when it appears and tied to the field by id. */
export function FieldError({ id, children }: { id?: string; children?: string | null }) {
  return (
    <p id={id} role="alert" className="text-sm text-danger empty:hidden">
      {children ? (
        <span className="flex items-start gap-1.5">
          <AlertIcon className="mt-1 size-4" />
          <span>{children}</span>
        </span>
      ) : null}
    </p>
  );
}

function FieldShell({
  id,
  label,
  hint,
  error,
  optional,
  hideLabel,
  children,
}: FieldProps & { id: string; children: ReactNode }) {
  const t = useMessages("common").ui;
  return (
    <div data-wrong={error ? "" : undefined} className="grid content-start gap-1.5">
      <label htmlFor={id} className={hideLabel ? "sr-only" : "text-sm font-bold text-text"}>
        {label}
        {optional ? <span className="ms-1.5 font-normal text-subtle">({t.optional})</span> : null}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </div>
  );
}

export type InputProps = ComponentProps<"input"> &
  FieldProps & {
    /** Icon or short text inside the start of the field. */
    start?: ReactNode;
    /** A button inside the end of the field: one <IconButton />, for example to show a password. */
    end?: ReactNode;
    /** Shows a small lock: the value is given and cannot be edited (use with readOnly). */
    locked?: boolean;
  };

/** Phone numbers, e-mails and codes: pass dir="ltr"; the text still starts at the field's edge. */
export function Input({
  label,
  hint,
  error,
  optional,
  hideLabel,
  start,
  end,
  locked,
  id: givenId,
  className,
  dir,
  ...rest
}: InputProps) {
  const { id, aria } = useField({ hint, error }, givenId);
  return (
    <FieldShell {...{ id, label, hint, error, optional, hideLabel }}>
      <span className="relative block">
        {start ? (
          <span className="pointer-events-none absolute inset-y-0 start-0 grid w-11 place-items-center text-subtle">
            {start}
          </span>
        ) : null}
        <input
          {...rest}
          {...aria}
          dir={dir}
          required={rest.required ?? !optional}
          className={cx(
            control,
            readOnly,
            controlBorder(Boolean(error)),
            Boolean(start) && besideStart,
            (locked || Boolean(end)) && besideEnd,
            dir === "ltr" && "rtl:text-right",
            className,
          )}
        />
        {end ? <span className="absolute inset-y-0 end-0 grid w-11 place-items-center">{end}</span> : null}
        {locked && !end ? (
          <span className="pointer-events-none absolute inset-y-0 end-0 grid w-11 place-items-center text-subtle">
            <LockIcon className="size-4" />
          </span>
        ) : null}
      </span>
    </FieldShell>
  );
}

export function Textarea({
  label,
  hint,
  error,
  optional,
  hideLabel,
  id: givenId,
  className,
  rows = 3,
  ...rest
}: ComponentProps<"textarea"> & FieldProps) {
  const { id, aria } = useField({ hint, error }, givenId);
  return (
    <FieldShell {...{ id, label, hint, error, optional, hideLabel }}>
      <textarea
        {...rest}
        {...aria}
        rows={rows}
        required={rest.required ?? !optional}
        className={cx(control, readOnly, controlBorder(Boolean(error)), "resize-y", className)}
      />
    </FieldShell>
  );
}

export type SelectProps = Omit<SelectControlProps, "title" | "labels" | "rootClassName"> &
  Omit<FieldProps, "label"> & { label: string };

/**
 * One choice out of a list, written with <option> children like the native element. The list
 * opens under the field on a wide screen and as a sheet from the bottom on a phone; a long one
 * gets a search box.
 */
export function Select({
  label,
  hint,
  error,
  optional,
  hideLabel,
  id: givenId,
  className,
  required,
  children,
  ...rest
}: SelectProps) {
  const { id, aria } = useField({ hint, error }, givenId);
  const t = useMessages("common");
  return (
    <FieldShell {...{ id, label, hint, error, optional, hideLabel }}>
      <SelectControl
        {...rest}
        {...aria}
        required={required ?? !optional}
        title={label}
        labels={{ search: t.ui.search, empty: t.ui.noResults, close: t.actions.close }}
        className={cx(control, controlBorder(Boolean(error)), className)}
      >
        {children}
      </SelectControl>
    </FieldShell>
  );
}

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
          "min-h-12 rounded-l-control border border-r-0 bg-bg-raised pl-3 pr-2.5 text-base text-text",
          "transition-[border-color,background-color] hover:bg-surface-2 disabled:opacity-60",
          border,
        )}
        className={cx(control, readOnly, border, "rounded-l-none")}
      />
    </FieldShell>
  );
}

const tick =
  "mt-0.5 size-6 shrink-0 appearance-none border-2 border-line-control bg-bg-raised transition-colors " +
  "hover:border-muted checked:border-accent checked:bg-accent disabled:opacity-60 " +
  "bg-center bg-no-repeat aria-invalid:border-danger";

type CheckProps = Omit<ComponentProps<"input">, "type"> & Pick<FieldProps, "label" | "hint" | "error">;

/** One yes/no choice. Links inside the label stay links. */
export function Checkbox({ label, hint, error, id: givenId, className, ...rest }: CheckProps) {
  const { id, aria } = useField({ hint, error }, givenId);
  return (
    <div data-wrong={error ? "" : undefined} className={cx("grid gap-1.5", className)}>
      <div className="flex min-h-11 items-start gap-3 py-2">
        <input
          {...rest}
          {...aria}
          type="checkbox"
          className={cx(tick, "mq-check rounded-xs")}
        />
        <label htmlFor={id} className="text-sm text-text">
          {label}
        </label>
      </div>
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </div>
  );
}

export type RadioOption<T extends string = string> = {
  value: T;
  label: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
};

/** One choice out of a few, all visible. Arrow keys move between the options. */
export function RadioGroup<T extends string>({
  label,
  hint,
  error,
  name,
  value,
  onChange,
  options,
  hideLabel,
}: Pick<FieldProps, "label" | "hint" | "error" | "hideLabel"> & {
  name?: string;
  value: T | null;
  onChange: (value: T) => void;
  options: readonly RadioOption<T>[];
}) {
  const { id, aria } = useField({ hint, error });
  return (
    <fieldset aria-describedby={aria["aria-describedby"]} className="grid gap-2">
      <legend className={hideLabel ? "sr-only" : "mb-1.5 text-sm font-bold text-text"}>{label}</legend>
      {options.map((option) => (
        <label
          key={option.value}
          className={
            "flex min-h-12 items-start gap-3 rounded-control border border-line px-3.5 py-3 transition-colors " +
            "hover:bg-surface-2 has-checked:border-accent has-checked:bg-accent-soft has-disabled:opacity-50"
          }
        >
          <input
            type="radio"
            name={name ?? id}
            value={option.value}
            checked={value === option.value}
            disabled={option.disabled}
            onChange={() => onChange(option.value)}
            className={cx(tick, "mq-radio rounded-full")}
          />
          <span className="grid text-sm">
            <span className="font-bold text-text">{option.label}</span>
            {option.hint ? <span className="text-muted">{option.hint}</span> : null}
          </span>
        </label>
      ))}
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </fieldset>
  );
}
