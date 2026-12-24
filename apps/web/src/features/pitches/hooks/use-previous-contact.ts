import { useEffect } from "react";
import { getDraft, setDraft } from "@/lib/contact-draft";
import { formatPhone } from "@/lib/phone";
import { useSession } from "@/lib/session";
import { pitchesApi } from "../api";

/**
 * Fills the contact fields with what the same customer last booked with. The server is asked
 * for it each time; nothing more is stored in the browser than the draft the fields keep
 * anyway. What the visitor typed is never replaced.
 */
export function usePreviousContact(): void {
  const { status, demo, user } = useSession();
  const name = user?.name ?? "";
  const phone = user?.phone ?? "";
  const wanted = status === "ready" && !demo && user !== null && !(name && phone);

  useEffect(() => {
    if (!wanted || getDraft()) return;
    let current = true;
    pitchesApi.previousContact().then(
      (last) => {
        if (!current || !last || getDraft()) return;
        setDraft({ name: name || last.name, phone: formatPhone(phone || last.phone) });
      },
      // The fields are simply empty, as they are for a first booking.
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [wanted, name, phone]);
}
