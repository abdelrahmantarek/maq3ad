import { visitorApi } from "@/features/auth/lib/session-end";
import type { AccountApi } from "./types";

export const httpAccount: AccountApi = {
  update: (patch) => visitorApi("/me", { method: "PATCH", body: patch }),
  changePassword: (input) => visitorApi("/me/password", { method: "POST", body: input }),
  exportData: async () => {
    const data = await visitorApi<unknown>("/me/export", { cache: "no-store" });
    return new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  },
  deletionPreview: (signal) => visitorApi("/me/deletion-preview", { signal, cache: "no-store" }),
  deleteAccount: ({ password }) =>
    visitorApi("/me", { method: "DELETE", body: { confirm: "DELETE", ...(password ? { password } : {}) } }),
};
