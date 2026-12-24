"use client";

import { mountSeatPicker, type SeatPickerFailure, type SeatSession } from "@maq3ad/seatmap";
import "@maq3ad/seatmap/styles.css";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Countdown } from "@/components/ui/countdown";
import { ClockIcon } from "@/components/ui/icons";
import type { MatchDetail, StadiumLayout } from "@/features/matches/api";
import { useLocale, useMessages } from "@/lib/messages";
import { useSeatView } from "../use-seat-view";
import { MatchStrip } from "./MatchStrip";

export { preloadStadium } from "@maq3ad/seatmap";

export type StageProps = {
  match: MatchDetail;
  layout: StadiumLayout;
  session: SeatSession;
  onCheckout: () => void;
  onExit: () => void;
  onList: () => void;
  onFailure: (reason: SeatPickerFailure) => void;
};

/** The 3D stadium. Loaded on this screen only; it brings three.js with it. */
export default function Stage({ match, layout, session, onCheckout, onExit, onList, onFailure }: StageProps) {
  const t = useMessages("tickets").seats;
  const locale = useLocale();
  const box = useRef<HTMLDivElement>(null);
  const [places, setPlaces] = useState<{ slot: HTMLElement; about: HTMLElement } | null>(null);

  const checkout = useEffectEvent(onCheckout);
  const exit = useEffectEvent(onExit);
  const list = useEffectEvent(onList);
  const fail = useEffectEvent(onFailure);
  const mount = useEffectEvent((container: HTMLElement) =>
    mountSeatPicker(container, {
      lang: locale,
      session,
      stadium: { name: match.stadium.name, layout },
      match: {
        label: {
          ar: [match.competition.name.ar, match.round?.ar].filter(Boolean).join("، "),
          en: [match.competition.name.en, match.round?.en].filter(Boolean).join(", "),
        },
        kickoffAt: match.kickoffAt,
        timeZone: match.stadium.timeZone,
        home: match.home,
        away: match.away,
      },
      categories: match.categories,
      currency: match.currency,
      maxSeats: match.policy.maxSeatsPerCustomer,
      onCheckout: () => checkout(),
      onExit: () => exit(),
      tools: [{ id: "list", label: { ar: t.asList, en: t.asList }, run: () => list() }],
      onFailure: (reason) => fail(reason),
    }),
  );

  // Prices and names cannot change under a visitor who is choosing: only another match,
  // stadium or basket is a reason to build the scene again.
  useEffect(() => {
    if (!box.current) return;
    const picker = mount(box.current);
    setPlaces({ slot: picker.slot, about: picker.about });
    return () => {
      setPlaces(null);
      picker.destroy();
    };
  }, [session, layout]);

  return (
    <div ref={box} className="absolute inset-0">
      {places ? createPortal(<HeldClock session={session} label={t.heldFor} />, places.slot) : null}
      {places ? createPortal(<MatchStrip match={match} />, places.about) : null}
    </div>
  );
}

/** Time left on the hold, beside the seats it is about for as long as there is one. */
function HeldClock({ session, label }: { session: SeatSession; label: string }) {
  const { hold } = useSeatView(session);
  if (!hold?.expiresAt) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-sm font-bold">
      <ClockIcon className="size-3.5 text-accent-text" />
      <span className="sr-only">{label}</span>
      <Countdown key={hold.expiresAt} to={hold.expiresAt} announce className="text-accent-text" />
    </span>
  );
}
