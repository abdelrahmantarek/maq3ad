"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { isApiError } from "@/lib/api";
import { pitchesApi, type PitchBooking } from "../api";
import { unpaidDeadline } from "../domain/booking";

/** The booking this visit worked on last, so the next page can show it at once. */
let recent: PitchBooking | null = null;

export function rememberBooking(booking: PitchBooking | null): void {
  recent = booking;
}

/** The total on screen when the visitor chose, to tell them when the booking costs another. */
let quote: { bookingId: string; totalMinor: number } | null = null;

export function rememberQuote(bookingId: string, totalMinor: number): void {
  quote = { bookingId, totalMinor };
}

/** What the visitor saw before booking, if the price has changed since; null when it has not. */
export function outdatedQuote(booking: PitchBooking): number | null {
  if (quote?.bookingId !== booking.id || quote.totalMinor === booking.pricing.totalMinor) return null;
  return quote.totalMinor;
}

export type BookingState = {
  booking: PitchBooking | null;
  /** "missing" also covers another customer's booking: the server does not tell them apart. */
  problem: "missing" | "failed" | null;
  error: unknown;
  reload: () => Promise<PitchBooking | null>;
  /** Puts the booking a write returned on screen without asking for it again. */
  show: (booking: PitchBooking) => void;
  /** For the end of a countdown: the server decides, and may be a moment behind. */
  settle: () => void;
};

type Shown = Pick<BookingState, "booking" | "problem" | "error">;

/** One booking, read again whenever the visitor comes back to the page. */
export function useBooking(id: string): BookingState {
  const [state, setState] = useState<Shown>(() => ({
    booking: recent?.id === id ? recent : null,
    problem: null,
    error: null,
  }));
  const latest = useRef(0);

  function show(booking: PitchBooking): void {
    latest.current += 1;
    rememberBooking(booking);
    setState({ booking, problem: null, error: null });
  }

  function reload(): Promise<PitchBooking | null> {
    const turn = ++latest.current;
    return pitchesApi.getBooking(id).then(
      (booking) => {
        if (turn === latest.current) show(booking);
        return booking;
      },
      (error: unknown) => {
        if (turn !== latest.current) return null;
        const missing = isApiError(error, "not_found") || isApiError(error, "unauthenticated");
        if (missing) recent = null;
        setState((last) => ({
          booking: missing ? null : last.booking,
          problem: missing ? "missing" : "failed",
          error,
        }));
        return null;
      },
    );
  }

  function settle(): void {
    void reload().then((booking) => {
      if (booking && unpaidDeadline(booking)) setTimeout(() => void reload(), 1500);
    });
  }

  const refresh = useEffectEvent(() => {
    if (document.visibilityState === "visible") void reload();
  });

  useEffect(() => {
    refresh();
    const onVisible = () => refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [id]);

  return { ...state, reload, show, settle };
}
