"use client";

import { useEffect, useState } from "react";
import { serverNow } from "@/lib/clock";
import { pitchesApi, type Availability, type PitchBooking } from "../api";
import { openBookingOf } from "../domain/booking";

/**
 * The visitor's unfinished booking of this pitch, looked for only when the hours show that
 * some of them are theirs. `forget` hides it as soon as it was given up.
 */
export function useOpenBooking(pitchId: string, availability: Availability | null) {
  const [found, setFound] = useState<PitchBooking | null>(null);
  const mine = availability?.days.some((day) => day.slots.some((slot) => slot.status === "mine")) ?? false;

  useEffect(() => {
    if (!mine) return;
    let wanted = true;
    pitchesApi.listBookings({ pageSize: 50 }).then(
      ({ items }) => {
        if (wanted) setFound(openBookingOf(items, pitchId, serverNow()));
      },
      () => {
        // The notice is a convenience; the hours themselves already say "yours".
      },
    );
    return () => {
      wanted = false;
    };
  }, [mine, availability, pitchId]);

  return { booking: mine ? found : null, forget: () => setFound(null) };
}
