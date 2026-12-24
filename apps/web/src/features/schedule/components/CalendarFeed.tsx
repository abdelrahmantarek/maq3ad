"use client";

import { useLayoutEffect, useState } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/field";
import { CalendarIcon, CopyIcon, RefreshIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/notice";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { formatInstant } from "@/lib/format";
import { useLocale, useMessages } from "@/lib/messages";
import { fill } from "@/lib/text";
import { scheduleApi } from "../api";
import { PLACE_TIME_ZONE } from "../domain/dates";
import { webcalUrl } from "../domain/ics";
import { useFeed } from "../lib/queries";

/** The private subscription link: made on request, shown once, renewed or turned off at will. */
export function CalendarFeed() {
  const locale = useLocale();
  const t = useMessages("schedule").feed;
  const feed = useFeed();
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState<"create" | "stop" | null>(null);
  const [confirming, setConfirming] = useState(false);

  // The link opens the whole calendar: it is gone from the page once the visitor leaves it.
  useLayoutEffect(() => () => setUrl(null), []);

  async function create() {
    const renewed = feed.data?.active === true;
    setBusy("create");
    try {
      setUrl((await scheduleApi.createFeed()).url);
      if (renewed) toast({ message: t.rotated, tone: "success" });
      feed.reload();
    } catch {
      toast({ message: t.failed, tone: "danger" });
    }
    setBusy(null);
    setConfirming(false);
  }

  async function stop() {
    setBusy("stop");
    try {
      await scheduleApi.deleteFeed();
      setUrl(null);
      feed.reload();
      toast({ message: t.stopped, tone: "success" });
    } catch {
      toast({ message: t.failed, tone: "danger" });
    }
    setBusy(null);
  }

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      toast({ message: t.copied, tone: "success" });
    } catch {
      toast({ message: t.copyFailed, tone: "danger" });
    }
  }

  const active = feed.data?.active === true;
  // A link that has stopped working in the meantime (a new password ends it) is not offered for copying.
  const over = feed.data?.active === false && !feed.loading && feed.error === undefined;
  return (
    <div className="grid gap-3 md:gap-4">
      <p className="text-sm text-muted">{t.body}</p>
      <Notice tone="warn">{t.warning}</Notice>
      {url && !over ? (
        <div className="drop grid gap-3">
          <Input
            label={t.url}
            hint={t.once}
            dir="ltr"
            readOnly
            value={url}
            onFocus={(event) => event.currentTarget.select()}
          />
          <div className="flex flex-wrap gap-2.5">
            <Button icon={<CopyIcon />} onClick={() => void copy(url)}>
              {t.copy}
            </Button>
            <a href={webcalUrl(url)} className={buttonClass("secondary")}>
              <CalendarIcon />
              {t.open}
            </a>
          </div>
        </div>
      ) : null}
      {feed.data ? (
        <div className="arrive flex flex-wrap items-center gap-x-4 gap-y-2.5">
          <p className="text-sm">
            {active && feed.data.createdAt
              ? fill(t.active, { date: formatInstant(feed.data.createdAt, PLACE_TIME_ZONE, locale, "date") })
              : t.inactive}
          </p>
          <div className="flex flex-wrap gap-2.5">
            {active ? (
              <>
                <Button variant="secondary" size="sm" icon={<RefreshIcon />} onClick={() => setConfirming(true)}>
                  {t.rotate}
                </Button>
                <Button variant="ghost" size="sm" busy={busy === "stop"} onClick={() => void stop()}>
                  {t.stop}
                </Button>
              </>
            ) : (
              <Button variant="secondary" busy={busy === "create"} onClick={() => void create()}>
                {busy === "create" ? t.creating : t.create}
              </Button>
            )}
          </div>
        </div>
      ) : feed.error !== undefined ? (
        <p role="alert" className="flex flex-wrap items-center gap-3 text-sm text-danger">
          {t.failed}
          <Button variant="secondary" size="sm" onClick={feed.reload}>
            {t.retry}
          </Button>
        </p>
      ) : (
        <Skeleton className="h-11 w-56 max-w-full" />
      )}
      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={t.rotate}
        size="sm"
        footer={
          <>
            <Button busy={busy === "create"} onClick={() => void create()}>
              {t.rotate}
            </Button>
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              {t.cancel}
            </Button>
          </>
        }
      >
        <p>{t.rotateConfirm}</p>
      </Dialog>
    </div>
  );
}
