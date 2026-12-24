import { mockDelay } from "@/lib/api";
import { sampleContact } from "@/lib/legal";
import {
  accountsTable,
  consentsTable,
  digestOf,
  feedTable,
  mailboxTable,
  problem,
  randomToken,
  requireUser,
  sessionBookings,
  setCurrentUser,
  setSessionBookings,
} from "@/features/auth/api/mock-accounts";
import { checkNewPassword } from "@/features/auth/domain/validation";
import type { PitchBooking, TicketOrder } from "@/features/schedule/api/booking-types";
import { fromPitchBooking, fromTicketOrder, isUpcoming } from "@/features/schedule/domain/derive";
import type { AccountApi, DeletionItem } from "./types";

const wrongPassword = () =>
  problem(401, "invalid_credentials", "كلمة المرور الحالية غير صحيحة.", "The current password is wrong.");

async function passwordMatches(userId: string, password: string): Promise<boolean> {
  const row = accountsTable.byId(userId);
  return row !== null && (await digestOf(password, row.salt)) === row.digest;
}

export const mockAccount: AccountApi = {
  async update(patch) {
    await mockDelay();
    const before = requireUser();
    const user = { ...before };
    // Demo mode: whatever name or phone arrives, a sample value is stored.
    if (patch.name !== undefined) user.name = sampleContact[user.locale].name;
    if (patch.phone !== undefined) user.phone = patch.phone ? sampleContact[user.locale].phone : null;
    if (patch.locale !== undefined) user.locale = patch.locale;
    if (patch.marketingConsent !== undefined && patch.marketingConsent !== before.marketingConsent) {
      user.marketingConsent = patch.marketingConsent;
      consentsTable.add({
        userId: user.id,
        kind: "marketing",
        granted: patch.marketingConsent,
        version: null,
        locale: user.locale,
        at: new Date().toISOString(),
      });
    }
    setCurrentUser(user);
    return { user };
  },

  async changePassword({ currentPassword, newPassword }) {
    await mockDelay();
    const user = requireUser();
    if (!(await passwordMatches(user.id, currentPassword))) throw wrongPassword();
    const invalid = checkNewPassword(newPassword);
    if (invalid) {
      throw problem(400, "validation_failed", "راجع كلمة المرور.", "Check the password.", {
        errors: [{ field: "newPassword", code: invalid, message: "" }],
      });
    }
    const row = accountsTable.byId(user.id);
    if (!row) throw wrongPassword();
    const salt = randomToken();
    accountsTable.save({ ...row, salt, digest: await digestOf(newPassword, salt) });
    // As on the server: the calendar link ends with the old password.
    feedTable.write(null);
  },

  async exportData() {
    await mockDelay();
    const user = requireUser();
    const data = {
      exportedAt: new Date().toISOString(),
      demo: true,
      user,
      consents: consentsTable.of(user.id).map(({ kind, granted, version, locale, at }) => ({
        kind,
        granted,
        version,
        locale,
        at,
      })),
      ...sessionBookings(),
      calendarFeed: { active: feedTable.read() !== null, createdAt: feedTable.read()?.createdAt ?? null },
    };
    return new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  },

  async deletionPreview() {
    await mockDelay();
    requireUser();
    const now = Date.now();
    const { ticketOrders, pitchBookings } = sessionBookings() as {
      ticketOrders: TicketOrder[];
      pitchBookings: PitchBooking[];
    };
    const rows = [
      ...ticketOrders.map((order) => ({ item: fromTicketOrder(order, now), refund: order.refundableMinor })),
      ...pitchBookings.map((booking) => ({ item: fromPitchBooking(booking, now), refund: booking.refundableMinor })),
    ];
    const items: DeletionItem[] = rows
      .filter(({ item }) => isUpcoming(item, now))
      .sort((a, b) => Date.parse(a.item.startsAt) - Date.parse(b.item.startsAt))
      .map(({ item, refund }) => ({
        kind: item.kind,
        id: item.id,
        code: item.code,
        title: item.title,
        startsAt: item.startsAt,
        refundMinor: item.status === "confirmed" ? refund : 0,
      }));
    return { items, totalRefundMinor: items.reduce((sum, item) => sum + item.refundMinor, 0), currency: "EGP" };
  },

  async deleteAccount({ password }) {
    await mockDelay();
    const user = requireUser();
    if (user.kind === "member") {
      if (!password) {
        throw problem(400, "password_required", "اكتب كلمة المرور للتأكيد.", "Enter your password to confirm.");
      }
      if (!(await passwordMatches(user.id, password))) throw wrongPassword();
    }
    accountsTable.remove(user.id);
    consentsTable.forget(user.id);
    mailboxTable.forget(user.id);
    feedTable.write(null);
    setSessionBookings({ ticketOrders: [], pitchBookings: [] });
    setCurrentUser(null);
  },
};
