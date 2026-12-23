"use client";

import { useState } from "react";
import { Button, buttonClass, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { CalendarIcon, DownloadIcon, ExternalIcon } from "@/components/ui/icons";
import { toast } from "@/components/ui/toast";
import { pick } from "@/i18n";
import { useLocale, useMessages } from "@/lib/messages";
import { scheduleApi, type ScheduleItem } from "../api";
import { googleCalendarUrl } from "../domain/ics";
import { saveBlob } from "../lib/save-blob";

/** The .ics file of one booking, or of everything upcoming when no item is given. */
export function CalendarFileButton({
  item,
  label,
  variant = "secondary",
  size,
  block,
}: {
  item?: ScheduleItem;
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
}) {
  const locale = useLocale();
  const t = useMessages("schedule").export;
  const [busy, setBusy] = useState(false);
  const ref = item ? { kind: item.kind, id: item.id } : undefined;
  const href = scheduleApi.fileHref(locale, ref);
  // A real address lets a phone open the file in its own calendar instead of saving it.
  if (href) {
    return (
      <a href={href} download={fileNameOf(t.fileName, item)} className={buttonClass(variant, size, block ? "w-full" : undefined)}>
        <DownloadIcon />
        {label}
      </a>
    );
  }
  return (
    <Button
      variant={variant}
      size={size}
      block={block}
      busy={busy}
      icon={<DownloadIcon />}
      onClick={async () => {
        setBusy(true);
        try {
          saveBlob(await scheduleApi.file(locale, ref), fileNameOf(t.fileName, item));
          toast({ message: t.done, tone: "success" });
        } catch {
          toast({ message: t.failed, tone: "danger" });
        }
        setBusy(false);
      }}
    >
      {label}
    </Button>
  );
}

const fileNameOf = (base: string, item?: ScheduleItem) => (item ? `${base}-${item.code}.ics` : `${base}.ics`);

/** The two ways to keep one booking in the visitor's own calendar. */
export function CalendarChoices({ item }: { item: ScheduleItem }) {
  const locale = useLocale();
  const t = useMessages("schedule").export;
  const google = googleCalendarUrl({
    title: pick(item.title, locale),
    location: `${pick(item.place.name, locale)}, ${pick(item.place.city, locale)}`,
    description: `${pick(item.subtitle, locale)}\n${item.code}\n${t.demoNote}`,
    startsAt: item.startsAt,
    endsAt: item.endsAt,
  });
  return (
    <ul className="grid gap-3">
      <li className="grid gap-1">
        <CalendarFileButton item={item} label={t.file} block />
        <p className="text-xs text-muted">{t.fileHint}</p>
      </li>
      <li className="grid gap-1">
        <a href={google} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "md", "w-full")}>
          <ExternalIcon />
          {t.google}
        </a>
        <p className="text-xs text-muted">{t.googleHint}</p>
      </li>
    </ul>
  );
}

export function AddToCalendar({ item, className }: { item: ScheduleItem; className?: string }) {
  const t = useMessages("schedule").export;
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="secondary"
        className={className}
        icon={<CalendarIcon />}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {t.add}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t.add} size="sm">
        <CalendarChoices item={item} />
      </Dialog>
    </>
  );
}
