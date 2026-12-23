"use client";

import { useErrorText } from "@/components/ui/error-state";
import { isApiError } from "@/lib/api";
import { useMessages } from "@/lib/messages";

/** The sentence for a failed booking call: this feature's own words first, then the shared ones. */
export function useProblemText(): (error: unknown) => string {
  const t = useMessages("pitches").errors;
  const shared = useErrorText();
  return (error) => {
    if (isApiError(error) && Object.hasOwn(t, error.code)) return t[error.code as keyof typeof t];
    return shared(error);
  };
}
