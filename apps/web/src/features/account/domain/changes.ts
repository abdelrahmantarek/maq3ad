import type { User } from "@/lib/session";
import type { ProfilePatch } from "../api/types";

type Profile = Pick<User, "name" | "phone" | "locale">;

/** Only what differs from the stored profile, or `null` when nothing does. */
export function profileChanges(stored: Profile, edited: { name: string } & Omit<Profile, "name">): ProfilePatch | null {
  const patch: ProfilePatch = {};
  if (edited.name !== (stored.name ?? "")) patch.name = edited.name;
  if (edited.phone !== stored.phone) patch.phone = edited.phone;
  if (edited.locale !== stored.locale) patch.locale = edited.locale;
  return Object.keys(patch).length > 0 ? patch : null;
}
