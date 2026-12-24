import type { Tone } from "./badge";

export type ToastInput = {
  message: string;
  tone?: Extract<Tone, "neutral" | "success" | "danger" | "info">;
  /** One optional action, such as undo. The toast stays longer when it has one. */
  action?: { label: string; onAction: () => void };
  /** Milliseconds; 0 keeps it until dismissed. */
  duration?: number;
};

/** `leaving`: dismissed, and on its way out. */
export type Toast = ToastInput & { id: number; leaving?: boolean };

const limit = 3;
let toasts: readonly Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function set(next: readonly Toast[]): void {
  toasts = next;
  for (const listener of listeners) listener();
}

/** Says something short about what just happened: toast({ message: t.saved, tone: "success" }). */
export function toast(input: ToastInput): number {
  const id = nextId++;
  set([...toasts.filter((item) => item.message !== input.message), { ...input, id }].slice(-limit));
  return id;
}

/** Takes a toast off the screen: it fades, and the one who draws it calls `removeToast` then. */
export function dismissToast(id: number): void {
  set(toasts.map((item) => (item.id === id ? { ...item, leaving: true } : item)));
}

export function removeToast(id: number): void {
  set(toasts.filter((item) => item.id !== id));
}

export const toastStore = {
  get: () => toasts,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
