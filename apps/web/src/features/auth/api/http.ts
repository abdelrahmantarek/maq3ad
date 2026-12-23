import { api } from "@/lib/api";
import type { AuthApi } from "./types";

export const httpAuth: AuthApi = {
  register: (input) => api("/auth/register", { method: "POST", body: input }),
  login: (input) => api("/auth/login", { method: "POST", body: input }),
  logout: () => api("/auth/logout", { method: "POST" }),
  forgotPassword: async (email) => {
    // Answers 202 with or without a body, whether or not the address is known.
    await api<unknown>("/auth/password/forgot", { method: "POST", body: { email } }).catch(ignoreEmptyBody);
  },
  resetPassword: (input) => api("/auth/password/reset", { method: "POST", body: input }),
  verifyEmail: (input) => api("/auth/email/verify", { method: "POST", body: input }),
  resendVerification: async () => {
    await api<unknown>("/auth/email/resend", { method: "POST" }).catch(ignoreEmptyBody);
  },
  mailbox: async () => [],
};

/** `api` parses JSON on every status but 204; a bodyless 202 is a success, not an error. */
export function ignoreEmptyBody(error: unknown): void {
  if (error instanceof SyntaxError) return;
  throw error;
}
