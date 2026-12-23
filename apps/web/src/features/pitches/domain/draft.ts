/**
 * What the visitor chose on the checkout page besides the contact details, kept for this tab
 * only so that a reload does not lose it. Deleted once the server has it.
 */
export type ExtrasDraft = { players: number | null; note: string };

export const emptyDraft: ExtrasDraft = { players: null, note: "" };

export const draftKey = (bookingId: string) => `mq:pitch-draft:${bookingId}`;

export function parseDraft(text: string | null): ExtrasDraft {
  if (!text) return emptyDraft;
  try {
    const { players, note } = JSON.parse(text) as Record<string, unknown>;
    return {
      players: typeof players === "number" && Number.isInteger(players) && players > 0 ? players : null,
      note: typeof note === "string" ? note : "",
    };
  } catch {
    return emptyDraft;
  }
}

export function readDraft(bookingId: string): ExtrasDraft {
  try {
    return parseDraft(window.sessionStorage.getItem(draftKey(bookingId)));
  } catch {
    return emptyDraft;
  }
}

/** `null` forgets it. Without storage the fields simply start empty after a reload. */
export function writeDraft(bookingId: string, draft: ExtrasDraft | null): void {
  try {
    if (draft === null) window.sessionStorage.removeItem(draftKey(bookingId));
    else window.sessionStorage.setItem(draftKey(bookingId), JSON.stringify(draft));
  } catch {
    // Storage is full or blocked.
  }
}
