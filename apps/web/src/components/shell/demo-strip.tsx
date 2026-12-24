"use client";

import { useSyncExternalStore } from "react";
import { IconButton } from "@/components/ui/button";
import { CloseIcon, InfoIcon } from "@/components/ui/icons";
import { cx } from "@/lib/cx";
import { useMessages } from "@/lib/messages";

/*
 * Whether the strip is folded into its badge. Kept in memory: it holds while the visitor
 * moves around the site and the full notice returns on the next visit.
 */
let folded = false;
const listeners = new Set<() => void>();

function setFolded(next: boolean): void {
  folded = next;
  for (const listener of listeners) listener();
}

function useFolded(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => folded,
    () => false,
  );
}

/** Says on every page that nothing here is real. It can be folded into a badge, never removed. */
export function DemoStrip() {
  const t = useMessages("common").demo;
  if (useFolded()) return null;
  return (
    <aside
      data-shell="demo-strip"
      aria-label={t.region}
      className="border-b border-warn-line bg-bg-raised text-warn"
    >
      <div className="shell flex items-center gap-2.5">
        <InfoIcon className="hidden size-4 sm:block" />
        <p className="flex-1 py-1.5 text-xs">{t.strip}</p>
        <IconButton
          label={t.collapse}
          icon={<CloseIcon className="size-4" />}
          onClick={() => setFolded(true)}
          className="-me-2.5 text-warn"
        />
      </div>
    </aside>
  );
}

/** The folded strip, next to the brand. Pressing it brings the full notice back. */
export function DemoBadge() {
  const t = useMessages("common").demo;
  const visible = useFolded();
  return (
    <button
      type="button"
      data-shell="demo-badge"
      title={t.strip}
      onClick={() => {
        setFolded(false);
        window.scrollTo({ top: 0 });
      }}
      className={cx(
        "relative min-h-7 items-center rounded-full border border-warn-line bg-warn-soft px-2.5 text-xs font-bold text-warn",
        "after:absolute after:-inset-2",
        visible ? "arrive inline-flex" : "hidden",
      )}
    >
      {t.badge}
      <span className="sr-only">: {t.expand}</span>
    </button>
  );
}
