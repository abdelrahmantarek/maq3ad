"use client";

import Link from "next/link";
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "@/lib/cx";

const track = "flex max-w-full gap-1 overflow-x-auto rounded-control border border-line bg-bg-raised p-1";
const item =
  "relative inline-flex min-h-9 flex-1 items-center justify-center gap-2 rounded-xs px-3.5 text-sm font-bold " +
  "whitespace-nowrap transition-colors after:absolute after:inset-x-0 after:-inset-y-1 " +
  "md:min-h-10 md:px-4 md:after:-inset-y-0.5";
const idle = "text-muted hover:text-text";
const chosen = "bg-surface-3 text-text";

export type SegmentedOption<T extends string> = { value: T; label: ReactNode; icon?: ReactNode; disabled?: boolean };

/** Switches between a few values in place (month or list). It is a radio group. */
export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
  block = false,
}: {
  /** Names the group for screen readers. */
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly SegmentedOption<T>[];
  block?: boolean;
}) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className={cx(track, block ? "w-full" : "w-fit")}>
      {options.map((option) => (
        <label
          key={option.value}
          className={cx(
            item,
            value === option.value ? chosen : idle,
            option.disabled && "opacity-50",
            "has-focus-visible:outline-2 has-focus-visible:outline-accent-text",
          )}
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            disabled={option.disabled}
            onChange={() => onChange(option.value)}
            className="sr-only"
          />
          {option.icon}
          {option.label}
        </label>
      ))}
    </div>
  );
}

/** The same look when each choice is an address: views and filters kept in the URL. */
export function SegmentedLinks({
  label,
  items,
  block = false,
}: {
  label: string;
  items: readonly { href: string; label: ReactNode; icon?: ReactNode; current: boolean }[];
  block?: boolean;
}) {
  return (
    <nav aria-label={label} className={cx(track, block ? "w-full" : "w-fit")}>
      {items.map((entry) => (
        <Link
          key={entry.href}
          href={entry.href}
          scroll={false}
          aria-current={entry.current ? "page" : undefined}
          className={cx(item, entry.current ? chosen : idle)}
        >
          {entry.icon}
          {entry.label}
        </Link>
      ))}
    </nav>
  );
}

export type Tab = { id: string; label: ReactNode; content: ReactNode };

/** Panels of one subject, one visible at a time. Arrow keys follow the reading direction. */
export function Tabs({
  label,
  tabs,
  selected,
  onSelect,
}: {
  label: string;
  tabs: readonly Tab[];
  /** Give both to control the tabs from outside; leave both out otherwise. */
  selected?: string;
  onSelect?: (id: string) => void;
}) {
  const base = useId();
  const [own, setOwn] = useState(tabs[0]?.id);
  const current = selected ?? own;
  const list = useRef<HTMLDivElement>(null);

  function select(id: string) {
    setOwn(id);
    onSelect?.(id);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const at = tabs.findIndex((tab) => tab.id === current);
    const next = {
      ArrowRight: rtl ? at - 1 : at + 1,
      ArrowLeft: rtl ? at + 1 : at - 1,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = tabs[(next + tabs.length) % tabs.length];
    if (!target) return;
    select(target.id);
    list.current?.querySelector<HTMLButtonElement>(`[data-tab="${CSS.escape(target.id)}"]`)?.focus();
  }

  return (
    <div className="grid gap-4">
      <div ref={list} role="tablist" aria-label={label} onKeyDown={onKeyDown} className={cx(track, "w-fit")}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`${base}-${tab.id}-tab`}
            data-tab={tab.id}
            aria-selected={tab.id === current}
            aria-controls={`${base}-${tab.id}`}
            tabIndex={tab.id === current ? 0 : -1}
            onClick={() => select(tab.id)}
            className={cx(item, tab.id === current ? chosen : idle)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`${base}-${tab.id}`}
          aria-labelledby={`${base}-${tab.id}-tab`}
          hidden={tab.id !== current}
          tabIndex={0}
          className="rounded-xs"
        >
          {tab.content}
        </div>
      ))}
    </div>
  );
}
