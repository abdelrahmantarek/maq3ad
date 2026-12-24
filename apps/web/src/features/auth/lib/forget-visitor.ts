import { clearResources } from "@/features/schedule/lib/resource";
import { setDraft } from "@/lib/contact-draft";
import { setSessionUser } from "@/lib/session-store";

/** What the site keeps in a tab about bookings in progress starts with this (see /cookies). */
const prefix = "mq:";

/**
 * Erases what was typed or remembered for a booking in this tab: name, phone, notes, the id
 * of an order on its way, the time of the reminder. The next person at a shared computer
 * must not find it.
 */
export function forgetDrafts(): void {
  // Also the copy in memory, which the open form shows.
  setDraft(null);
  try {
    const store = window.sessionStorage;
    const keys = Array.from({ length: store.length }, (_, index) => store.key(index));
    for (const key of keys) if (key?.startsWith(prefix)) store.removeItem(key);
  } catch {
    // Storage is blocked: nothing was kept.
  }
}

/** After signing out or deleting the account: nothing of the visitor stays in this page view or tab. */
export function forgetVisitor(): void {
  setSessionUser(null);
  clearResources();
  forgetDrafts();
}
