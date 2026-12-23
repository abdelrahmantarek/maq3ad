"use client";

import { usePathname } from "next/navigation";
import { useEffect, useEffectEvent } from "react";
import { LinkButton } from "@/components/ui/button";
import { Countdown } from "@/components/ui/countdown";
import { ClockIcon } from "@/components/ui/icons";
import { pick, type Dictionary } from "@/i18n";
import { useLocale } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { fill, plural } from "@/lib/text";
import { isPending } from "../domain/agenda";
import { usePending } from "../lib/queries";
import { useMinute } from "../lib/use-minute";
import "./pending-bar.css";

/**
 * Nothing at all for a visitor without a session or without unpaid bookings, and never a
 * request for one who has no session. The nearest deadline comes first.
 */
export function PendingBarView({ t }: { t: Dictionary["schedule"]["pendingBar"] }) {
  const locale = useLocale();
  const pathname = usePathname();
  const now = useMinute();
  const pending = usePending();
  const reload = useEffectEvent(() => pending.reload());

  // A step of a booking may have created, paid or released one.
  useEffect(() => reload(), [pathname]);

  if (now === null) return null;
  const items = (pending.data?.items ?? [])
    .filter((item) => isPending(item, now))
    .sort((a, b) => Date.parse(a.deadlineAt ?? "") - Date.parse(b.deadlineAt ?? ""));
  const [nearest] = items;
  if (!nearest?.deadlineAt) return null;
  // Its own page and the list of bookings already show the deadline and the button.
  const list = localePath(locale, "/bookings");
  if (pathname === list || items.some((item) => pathname.includes(item.id))) return null;

  const single = items.length === 1;
  return (
    <aside
      data-pending-bar
      aria-label={t.label}
      className="border-b border-warn-line bg-surface-2 shadow-raised"
    >
      <div className="shell flex h-14 items-center gap-3">
        <ClockIcon className="hidden text-warn sm:block" />
        <p className="line-clamp-2 min-w-0 flex-1 text-sm leading-snug">
          {single
            ? fill(t.one, { title: pick(nearest.title, locale) })
            : plural(locale, items.length, t.many)}
        </p>
        <Countdown to={nearest.deadlineAt} announce onEnd={pending.reload} className="text-warn" />
        <LinkButton size="sm" href={single ? localePath(locale, nearest.path) : list}>
          {single ? t.complete : t.show}
        </LinkButton>
      </div>
    </aside>
  );
}
