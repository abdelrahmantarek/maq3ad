"use client";

import { useRef, useState } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { ShareIcon } from "@/components/ui/icons";
import { toast } from "@/components/ui/toast";
import { useLocale, useMessages } from "@/lib/messages";
import { shareText, type ShareContent } from "./share-content";

function save(file: File) {
  const address = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = address;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(address), 10_000);
}

/**
 * Hands a booking to the phone's own share sheet, as a picture and in words. A browser without one
 * copies the words and offers the picture to keep.
 */
export function ShareButton({
  content,
  children,
  ...rest
}: Omit<ButtonProps, "onClick" | "busy" | "icon" | "content"> & { content: ShareContent }) {
  const common = useMessages("common");
  const t = common.share;
  const locale = useLocale();
  const [busy, setBusy] = useState(false);
  const drawn = useRef<{ of: string; file: Promise<File | null> } | null>(null);

  /** Drawn at the first touch: a share sheet opens only while the press that asked for it is fresh. */
  function picture(): Promise<File | null> {
    const of = JSON.stringify(content);
    if (drawn.current?.of !== of) {
      const file = import("./share-picture")
        .then(({ drawPicture }) => drawPicture(content, { locale, site: common.siteName, heading: t.heading }))
        .catch(() => {
          drawn.current = null;
          return null;
        });
      drawn.current = { of, file };
    }
    return drawn.current!.file;
  }

  async function share() {
    setBusy(true);
    const text = shareText(content, window.location.origin);
    try {
      if (typeof navigator.share === "function") {
        const file = await picture();
        const files = file ? { files: [file] } : {};
        const whole = { title: content.title, text, ...files };
        await navigator.share(file && navigator.canShare?.(whole) ? whole : { title: content.title, text });
      } else {
        const [file] = await Promise.all([picture(), navigator.clipboard.writeText(text)]);
        toast({
          message: t.copied,
          tone: "success",
          action: file ? { label: t.save, onAction: () => save(file) } : undefined,
        });
      }
    } catch (error) {
      // Closing the sheet is an answer, not a failure.
      if (!(error instanceof DOMException && error.name === "AbortError")) toast({ message: t.failed, tone: "danger" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button {...rest} icon={<ShareIcon />} busy={busy} onPointerDown={picture} onFocus={picture} onClick={share}>
      {children ?? t.button}
    </Button>
  );
}
