import { Suspense } from "react";
import { getDictionary, type Locale } from "@/i18n";
import { PendingBarView } from "./PendingBarView";

/** Slot under the header: bookings that still wait for payment. */
export default async function PendingBar({ locale }: { locale: Locale }) {
  const { schedule } = await getDictionary(locale);
  return (
    <Suspense fallback={null}>
      <PendingBarView t={schedule.pendingBar} />
    </Suspense>
  );
}
