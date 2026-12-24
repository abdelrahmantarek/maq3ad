"use client";

import { AlertIcon } from "@/components/ui/icons";
import { useMessages } from "@/lib/messages";
import { useOnline } from "@/lib/online";

/** At the very top, over the header, for as long as the device has no connection. */
export function OfflineBar() {
  const t = useMessages("common").errors;
  const online = useOnline();
  return (
    // The region exists from the start, or the news would not be read out.
    <div role="status" aria-live="polite">
      {online ? null : (
        <p data-offline-bar="" className="flex h-10 items-center justify-center gap-2 bg-warn-solid px-3 text-sm font-bold text-text">
          <AlertIcon className="size-4 shrink-0" />
          <span className="truncate">{t.offline}</span>
        </p>
      )}
    </div>
  );
}
