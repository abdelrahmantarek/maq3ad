"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { isApiError } from "@/lib/api";
import { serverNow } from "@/lib/clock";
import { localDateOf } from "@/lib/format";
import { pitchesApi, type Availability } from "../api";

const refreshEvery = 60_000;
const longestRange = 14;

export type Bookable = { pitchId: string; timeZone: string; bookAheadDays: number };

export type AvailabilityState = {
  data: Availability | null;
  /**
   * Why the last request failed, or null. With `data`, the hours shown are the last ones
   * received; a pitch that takes no bookings any more is "not_found" and keeps no hours.
   */
  error: unknown;
  reload: () => Promise<void>;
};

async function load({ pitchId, timeZone, bookAheadDays }: Bookable): Promise<Availability> {
  const days = Math.min(bookAheadDays, longestRange);
  const from = (now: number) => localDateOf(new Date(now).toISOString(), timeZone);
  const answer = await pitchesApi.getAvailability(pitchId, { from: from(serverNow()), days });
  const today = from(Date.parse(answer.serverTime));
  // A device clock on the wrong day asked for the wrong days: the server knows today.
  return answer.days[0]?.date === today ? answer : pitchesApi.getAvailability(pitchId, { from: today, days });
}

/**
 * The pitch's hours for the days that can be booked. They are asked for again every minute
 * while the page is visible, when the visitor comes back to it, and after their own changes;
 * the old hours stay on screen meanwhile, so nothing jumps.
 */
export function useAvailability(bookable: Bookable): AvailabilityState {
  const [state, setState] = useState<Pick<AvailabilityState, "data" | "error">>({ data: null, error: null });
  const latest = useRef(0);

  function reload(): Promise<void> {
    const turn = ++latest.current;
    return load(bookable).then(
      (data) => {
        if (turn === latest.current) setState({ data, error: null });
      },
      (error: unknown) => {
        if (turn !== latest.current) return;
        const gone = isApiError(error, "not_found");
        setState((last) => ({ data: gone ? null : last.data, error }));
      },
    );
  }

  const refresh = useEffectEvent(() => {
    if (document.visibilityState === "visible") void reload();
  });

  useEffect(() => {
    refresh();
    const timer = setInterval(() => refresh(), refreshEvery);
    const onVisible = () => refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [bookable.pitchId]);

  return { ...state, reload };
}
