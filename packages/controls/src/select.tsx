"use client";

import { useRef, useState, type ChangeEventHandler, type FocusEvent, type ReactNode } from "react";
import { DownIcon } from "./icons";
import { readOptions } from "./options";
import { usePicker, type PickerLabels } from "./picker";

export type SelectControlProps = {
  id?: string;
  name?: string;
  form?: string;
  value?: string | number;
  defaultValue?: string | number;
  /** As on a native select: the event's target is a select that holds the new value. */
  onChange?: ChangeEventHandler<HTMLSelectElement>;
  /** The keyboard left the field, list included. */
  onBlur?: (event: FocusEvent<HTMLElement>) => void;
  disabled?: boolean;
  required?: boolean;
  /** Classes of the button that shows the chosen option. */
  className?: string;
  /** Classes of the element around the button and its list. */
  rootClassName?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean | "true" | "false";
  /** <option> elements, as in a native select. */
  children: ReactNode;
  /** Heads the sheet on a phone: the field's label. */
  title: string;
  labels: PickerLabels;
  /** A search box above the options. Left out, a list of eight options or more gets one. */
  searchable?: boolean;
};

/**
 * A select with a list of its own: under the field on a wide screen, a sheet from the bottom
 * on a phone. It is written and read like a native select, and a real one (never shown) keeps
 * the value, so forms and `onChange` handlers work as they do with the native element.
 */
export function SelectControl({
  id,
  name,
  form,
  value,
  defaultValue,
  onChange,
  onBlur,
  disabled = false,
  required,
  className,
  rootClassName,
  children,
  title,
  labels,
  searchable,
  ...aria
}: SelectControlProps) {
  const root = useRef<HTMLSpanElement | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const native = useRef<HTMLSelectElement | null>(null);
  const controlled = value !== undefined;
  const [own, setOwn] = useState(defaultValue === undefined ? null : String(defaultValue));

  const options = readOptions(children);
  const wanted = controlled ? String(value) : own;
  // As the browser does: without a match the first option that can be chosen is the value.
  const chosen =
    options.find((option) => option.value === wanted) ?? options.find((option) => !option.disabled) ?? options[0] ?? null;

  const picker = usePicker({
    items: options,
    value: chosen?.value ?? null,
    onChoose(next) {
      const select = native.current;
      if (!select || select.value === next) return;
      select.value = next;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    },
    trigger,
    title,
    labels,
    searchable: searchable ?? options.length >= 8,
    disabled,
  });

  return (
    <span
      ref={root}
      className={rootClassName ? `mqc-root ${rootClassName}` : "mqc-root"}
      onBlur={(event) => {
        if (!root.current?.contains(event.relatedTarget as Node | null)) onBlur?.(event);
      }}
    >
      <button
        {...aria}
        ref={trigger}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={picker.open}
        aria-controls={picker.open ? picker.listId : undefined}
        aria-activedescendant={picker.activeId}
        aria-required={required ? true : undefined}
        disabled={disabled}
        className={className ? `mqc-trigger ${className}` : "mqc-trigger"}
        onClick={picker.toggle}
        onKeyDown={picker.onTriggerKey}
        onBlur={picker.onBlur}
      >
        <span className="mqc-value" lang={chosen?.lang}>
          {chosen?.label || "\u00a0"}
        </span>
        <DownIcon className="mqc-chevron" />
      </button>
      <select
        ref={native}
        hidden
        tabIndex={-1}
        aria-hidden="true"
        name={name}
        form={form}
        disabled={disabled}
        {...(controlled
          ? { value: String(value) }
          : { defaultValue: defaultValue === undefined ? undefined : String(defaultValue) })}
        onChange={(event) => {
          if (!controlled) setOwn(event.target.value);
          onChange?.(event);
        }}
      >
        {children}
      </select>
      {picker.element}
    </span>
  );
}
