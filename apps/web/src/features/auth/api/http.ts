import { api } from "@/lib/api";
import { visitorApi } from "../lib/session-end";
import type { AuthApi } from "./types";

export const httpAuth: AuthApi = {
  register: (input) => api("/auth/register", { method: "POST", body: input }),
  login: (input) => api("/auth/login", { method: "POST", body: input }),
  logout: () => api("/auth/logout", { method: "POST" }),
  // Answers the same whether or not the address is known.
  forgotPassword: (email) => api("/auth/password/forgot", { method: "POST", body: { email } }),
  resetPassword: (input) => api("/auth/password/reset", { method: "POST", body: input }),
  verifyEmail: (input) => api("/auth/email/verify", { method: "POST", body: input }),
  resendVerification: () => visitorApi("/auth/email/resend", { method: "POST" }),
  mailbox: async () => [],
};
