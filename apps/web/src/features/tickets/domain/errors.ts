import type { Dictionary } from "@/i18n";
import { errorText } from "@/components/ui/error-state";
import { ApiError, isApiError } from "@/lib/api";

type Texts = Dictionary["tickets"]["errors"];

const texts: Partial<Record<string, keyof Texts>> = {
  seats_unavailable: "seatsUnavailable",
  too_many_seats: "tooManySeats",
  sales_not_open: "salesNotOpen",
  sales_closed: "salesClosed",
  hold_expired: "holdGone",
  hold_not_found: "holdGone",
  hold_changed: "holdChanged",
  payment_expired: "paymentExpired",
  payment_not_pending: "changed",
  order_not_payable: "changed",
  cancel_window_closed: "cancelClosed",
  order_not_cancellable: "changed",
  no_pending_change: "changed",
  version_conflict: "changed",
};

/** What went wrong and what to do about it, for the refusals of ticket booking. */
export function ticketErrorText(error: unknown, t: Texts, common: Dictionary["common"]["errors"]): string {
  const key = isApiError(error) ? texts[error.code] : undefined;
  return key ? t[key] : errorText(error, common);
}

/** The same error carrying that sentence, for shared parts that show an error's message. */
export function worded(error: unknown, message: string): unknown {
  if (!(error instanceof ApiError) || error.status === 0) return error;
  return new ApiError({ status: error.status, code: error.code, params: error.params, message });
}
