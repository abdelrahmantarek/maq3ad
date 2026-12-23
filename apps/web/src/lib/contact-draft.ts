import type { Contact } from "./session-store";

/**
 * What the visitor typed in the contact fields, kept for this tab only so that going back
 * a step or reloading does not lose it. Never used in demo mode. Listed on /cookies.
 */
export const contactDraftKey = "mq:contact-draft";

let raw: string | null | undefined;
let draft: Contact | null = null;
const listeners = new Set<() => void>();

export function parseDraft(value: string | null): Contact | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (typeof parsed !== "object" || parsed === null) return null;
    const { name, phone } = parsed as Record<string, unknown>;
    if (typeof name !== "string" || typeof phone !== "string") return null;
    return { name: name.slice(0, 80), phone: phone.slice(0, 40) };
  } catch {
    return null;
  }
}

function storage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function getDraft(): Contact | null {
  if (raw === undefined) {
    raw = storage()?.getItem(contactDraftKey) ?? null;
    draft = parseDraft(raw);
  }
  return draft;
}

export function setDraft(next: Contact | null): void {
  draft = next;
  raw = next ? JSON.stringify(next) : null;
  try {
    if (raw === null) storage()?.removeItem(contactDraftKey);
    else storage()?.setItem(contactDraftKey, raw);
  } catch {
    // Storage is full or blocked: the copy in memory still serves this page view.
  }
  for (const listener of listeners) listener();
}

export function subscribeDraft(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
