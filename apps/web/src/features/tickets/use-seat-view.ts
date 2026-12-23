"use client";

import type { SeatSession, SeatView } from "@maq3ad/seatmap/core";
import { useSyncExternalStore } from "react";

const copies = new WeakMap<SeatView, SeatView>();

/** The session changes its array of seats in place; React has to see a new one. */
function snapshot(session: SeatSession): SeatView {
  const view = session.view;
  let copy = copies.get(view);
  if (!copy) {
    copy = { ...view, status: view.status.slice() };
    copies.set(view, copy);
  }
  return copy;
}

/** Availability and the visitor's basket, as they change. */
export function useSeatView(session: SeatSession): SeatView {
  return useSyncExternalStore(
    session.subscribe,
    () => snapshot(session),
    () => snapshot(session),
  );
}
