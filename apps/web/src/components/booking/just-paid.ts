"use client";

import { useEffect, useState } from "react";

/** What the visitor has just paid for: its page is a moment to enjoy, once. */
let paid: string | null = null;

/** Call it right before going to the page of what was paid for. */
export function rememberPaid(id: string): void {
  paid = id;
}

/** True on the page opened straight from the payment, and never again after it. */
export function useJustPaid(id: string): boolean {
  const [just] = useState(() => paid === id);
  useEffect(() => {
    paid = null;
  }, []);
  return just;
}
