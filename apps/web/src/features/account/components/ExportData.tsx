"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useErrorText } from "@/components/ui/error-state";
import { DownloadIcon } from "@/components/ui/icons";
import { toast } from "@/components/ui/toast";
import { saveBlob } from "@/features/schedule/lib/save-blob";
import { useMessages } from "@/lib/messages";
import { accountApi } from "../api";

export function ExportData() {
  const t = useMessages("account").data;
  const errorText = useErrorText();
  const [busy, setBusy] = useState(false);

  async function download() {
    setBusy(true);
    try {
      saveBlob(await accountApi.exportData(), `${t.fileName}.json`);
      toast({ message: t.done, tone: "success" });
    } catch (error) {
      toast({ message: errorText(error), tone: "danger" });
    }
    setBusy(false);
  }

  return (
    <>
      <p className="text-sm text-muted">{t.body}</p>
      <div>
        <Button variant="secondary" icon={<DownloadIcon />} busy={busy} onClick={() => void download()}>
          {busy ? t.preparing : t.action}
        </Button>
      </div>
    </>
  );
}
