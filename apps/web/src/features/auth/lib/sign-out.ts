import { clearResources } from "@/features/schedule/lib/resource";
import { setSessionUser } from "@/lib/session";
import { authApi } from "../api";

/** Ends the session and forgets what this page view had loaded for it. Throws when the server refuses. */
export async function signOut(): Promise<void> {
  await authApi.logout();
  setSessionUser(null);
  clearResources();
}
