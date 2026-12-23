/** The signed-in person's own data: docs/api-contract.md section 2, everything under /me. */
import type { User } from "@/features/auth/api";
import type { Localized } from "@/features/schedule/api/booking-types";

export type ProfilePatch = {
  name?: string;
  phone?: string | null;
  locale?: "ar" | "en";
  marketingConsent?: boolean;
};

export type DeletionItem = {
  kind: "match" | "pitch";
  id: string;
  code: string;
  title: Localized;
  startsAt: string;
  refundMinor: number;
};

export type DeletionPreview = { items: DeletionItem[]; totalRefundMinor: number; currency: "EGP" };

export interface AccountApi {
  update(patch: ProfilePatch): Promise<{ user: User }>;
  changePassword(input: { currentPassword: string; newPassword: string }): Promise<void>;
  /** Everything stored about the person, consents included, as a JSON file. */
  exportData(): Promise<Blob>;
  deletionPreview(signal?: AbortSignal): Promise<DeletionPreview>;
  deleteAccount(input: { password?: string }): Promise<void>;
}
