import { authApi } from "../api";
import { forgetVisitor } from "./forget-visitor";

/** Ends the session and forgets the visitor. Throws, and forgets nothing, when the server refuses. */
export async function signOut(): Promise<void> {
  await authApi.logout();
  forgetVisitor();
}
