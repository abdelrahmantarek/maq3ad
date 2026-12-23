"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { serverNow } from "@/lib/clock";
import { localDateOf } from "@/lib/format";
import { pitchesApi, type Availability } from "../api";

const refreshEvery = 60_000;
const longestRange = 14;

export type Bookable = { pitchId: string; timeZone: string; bookAheadDays: number };

export type AvailabilityState = {
  data: Availability | null;
  /** The last request failed. With `data`, the hours shown are the last ones received. */
  failed: boolean;
  reload: () => Promise<void>;
};

async function load({ pitchId, timeZone, bookAheadDays }: Bookable): Promise<Availability | null> {
  const days = Math.min(bookAheadDays, longestRange);
  const from = (now: number) => localDateOf(new Date(now).toISOString(), timeZone);
  try {
    const answer = await pitchesApi.getAvailability(pitchId, { from: from(serverNow()), days });
    const today = from(Date.parse(answer.serverTime));
    // A device clock on the wrong day asked for the wrong days: the server knows today.
    return answer.days[0]?.date === today ? answer : await pitchesApi.getAvailability(pitchId, { from: today, days });
  } catch {
    return null;
  }
}

/**
 * The pitch's hours for the days that can be booked. They are asked for again every minute
 * while the page is visible, when the visitor comes back to it, and after their own changes;
 * the old hours stay on screen meanwhile, so nothing jumps.
 */
export function useAvailability(bookable: Bookable): AvailabilityState {
  const [state, setState] = useState<Pick<AvailabilityState, "data" | "failed">>({ data: null, failed: false });
  const latest = useRef(0);

  function reload(): Promise<void> {
    const turn = ++latest.current;
    return load(bookable).then((data) => {
      if (turn === latest.current) setState((last) => (data ? { data, failed: false } : { ...last, failed: true }));
    });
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
