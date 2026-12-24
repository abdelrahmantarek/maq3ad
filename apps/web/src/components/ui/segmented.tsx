"use client";

import Link from "next/link";
import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { useSlidingThumb } from "@/components/motion/use-motion";
import { cx } from "@/lib/cx";

/*
 * A row of pills. What does not fit scrolls sideways, to the edge of the screen: the padding is
 * room for the shadows and the focus ring, which a scrolling box would cut.
 */
const track = "no-scrollbar isolate -m-3 flex max-w-[calc(100%+1.5rem)] gap-1.5 md:gap-2 overflow-x-auto p-3";
/* The white of a pill is a layer of its own, so that the teal can slide over it and under the words. */
const item =
  "relative inline-flex min-h-8 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-bold whitespace-nowrap " +
  "transition-colors before:absolute before:inset-0 before:-z-2 before:rounded-full before:border before:border-line " +
  "before:bg-surface before:shadow-pill after:absolute after:inset-x-0 after:-inset-y-1.5 md:min-h-11 md:px-5 md:after:hidden";
const idle = "text-muted hover:text-green hover:before:border-line-strong";
const chosen = "text-green-ink";
/** The teal over the chosen pill. There is one, and it slides to the next choice. */
const thumb = <span data-thumb="" aria-hidden="true" className="action absolute inset-0 -z-1 rounded-full shadow-pill" />;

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
  const row = useSlidingThumb<HTMLDivElement>(value);
  return (
    <div ref={row} role="radiogroup" aria-label={label} className={cx(track, block ? "w-[calc(100%+1.5rem)] *:flex-1" : "w-fit")}>
      {options.map((option) => (
        <label
          key={option.value}
          className={cx(
            item,
            value === option.value ? chosen : idle,
            option.disabled && "opacity-50",
            "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus",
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
          {value === option.value ? thumb : null}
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
  const row = useSlidingThumb<HTMLElement>(items.find((entry) => entry.current)?.href ?? null);
  return (
    <nav ref={row} aria-label={label} className={cx(track, block ? "w-[calc(100%+1.5rem)] *:flex-1" : "w-fit")}>
      {items.map((entry) => (
        <Link
          key={entry.href}
          href={entry.href}
          scroll={false}
          aria-current={entry.current ? "page" : undefined}
          className={cx(item, entry.current ? chosen : idle)}
        >
          {entry.current ? thumb : null}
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
  const list = useSlidingThumb<HTMLDivElement>(current ?? null);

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
            {tab.id === current ? thumb : null}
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
