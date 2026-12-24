"use client";

import { usePathname } from "next/navigation";
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { LinkButton } from "@/components/ui/button";
import { Countdown } from "@/components/ui/countdown";
import { ClockIcon } from "@/components/ui/icons";
import type { Dictionary } from "@/i18n";
import { useLocale } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { useSession } from "@/lib/session";
import { fill, plural } from "@/lib/text";
import type { PendingItems } from "../api";
import { isPending } from "../domain/agenda";
import { textOf } from "../domain/names";
import { completePath, hasOwnCountdown } from "../domain/pending-bar";
import { readPendingHint, writePendingHint } from "../lib/pending-hint";
import { usePending } from "../lib/queries";
import { useMinute } from "../lib/use-minute";
import "./pending-bar.css";

const never = () => () => {};
const frame = "h-(--mq-pending-h) border-b border-warn-line bg-warn-soft";

/**
 * Nothing at all for a visitor without a session or without unpaid bookings, and never a
 * request for one who has no session. The nearest deadline comes first.
 */
export function PendingBarView({ t }: { t: Dictionary["schedule"]["pendingBar"] }) {
  const locale = useLocale();
  const pathname = usePathname();
  const now = useMinute();
  const pending = usePending();
  const { status, user } = useSession();
  const hint = useSyncExternalStore(never, readPendingHint, () => 0);
  const reload = useEffectEvent(() => pending.reload());

  // A step of a booking may have created, paid or released one.
  useEffect(() => reload(), [pathname]);

  const items =
    now === null
      ? []
      : (pending.data?.items ?? [])
          .filter((item) => isPending(item, now))
          .sort((a, b) => Date.parse(a.deadlineAt ?? "") - Date.parse(b.deadlineAt ?? ""));
  const [nearest] = items;
  const last = items.at(-1)?.deadlineAt ?? null;
  const answered = now !== null && status === "ready" && (user === null || pending.data !== undefined);
  useEffect(() => {
    if (answered) writePendingHint(last === null ? null : Date.parse(last));
  }, [answered, last]);

  // What was known while such a page was open may have changed on it: seats that were kept
  // become an order with another deadline. It is not shown again before a new answer.
  const own = hasOwnCountdown(pathname, items);
  const [outdated, setOutdated] = useState<PendingItems>();
  if (own && outdated !== pending.data) setOutdated(pending.data);
  const waiting = !answered || (pending.data !== undefined && pending.data === outdated);

  if (now === null || own) return null;
  const list = localePath(locale, "/bookings");
  if (waiting || !nearest?.deadlineAt) {
    const failed = status === "error" || pending.error !== undefined;
    const expected = waiting && !failed && hint > now && !pathname.startsWith(list);
    return expected ? <div data-pending-bar aria-hidden="true" className={frame} /> : null;
  }

  const single = items.length === 1;
  return (
    <aside data-pending-bar aria-label={t.label} className={frame}>
      <div className="arrive shell flex h-full items-center gap-3">
        <ClockIcon className="hidden text-warn sm:block" />
        <p className="line-clamp-2 min-w-0 flex-1 text-sm leading-snug">
          {single
            ? fill(t.one, { title: textOf(nearest.title, locale) })
            : plural(locale, items.length, t.many)}
        </p>
        <Countdown to={nearest.deadlineAt} announce onEnd={pending.reload} className="text-warn" />
        <LinkButton size="sm" href={single ? localePath(locale, completePath(nearest)) : list}>
          {single ? t.complete : t.show}
        </LinkButton>
      </div>
    </aside>
  );
}
