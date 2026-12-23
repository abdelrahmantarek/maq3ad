import { api } from "@/lib/api";
import type { AccountApi } from "./types";

export const httpAccount: AccountApi = {
  update: (patch) => api("/me", { method: "PATCH", body: patch }),
  changePassword: (input) => api("/me/password", { method: "POST", body: input }),
  exportData: async () => {
    const data = await api<unknown>("/me/export", { cache: "no-store" });
    return new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  },
  deletionPreview: (signal) => api("/me/deletion-preview", { signal, cache: "no-store" }),
  deleteAccount: ({ password }) =>
    api("/me", { method: "DELETE", body: { confirm: "DELETE", ...(password ? { password } : {}) } }),
};
