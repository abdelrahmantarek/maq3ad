import { mockDelay } from "@/lib/api";
import { sampleContact } from "@/lib/legal";
import { checkEmail, checkName, checkNewPassword, cleanText, normalizeEmail } from "../domain/validation";
import {
  accountsTable,
  consentsTable,
  currentUser,
  digestOf,
  feedTable,
  mailboxTable,
  problem,
  randomToken,
  requireUser,
  sessionBookings,
  setCurrentUser,
  setSessionBookings,
} from "./mock-accounts";
import type { AuthApi, User } from "./types";

const invalidField = (field: string, code: string) =>
  problem(400, "validation_failed", "راجع الحقول المطلوبة.", "Check the highlighted fields.", {
    errors: [{ field, code, message: "" }],
  });

const badCredentials = () =>
  problem(401, "invalid_credentials", "البريد أو كلمة المرور غير صحيحة.", "Wrong e-mail or password.");

const badToken = () =>
  problem(400, "invalid_token", "الرابط غير صالح أو انتهت مدته.", "This link is invalid or has expired.");

/** Sets the bookings of the session aside for their owner before the session changes hands. */
function parkSession(user: User | null): void {
  if (user?.kind !== "member") return;
  const row = accountsTable.byId(user.id);
  if (row) accountsTable.save({ ...row, parked: sessionBookings() });
}

function endSession(): void {
  parkSession(currentUser());
  setSessionBookings({ ticketOrders: [], pitchBookings: [] });
  setCurrentUser(null);
}

export const mockAuth: AuthApi = {
  async register(input) {
    await mockDelay();
    const guest = currentUser();
    if (guest?.kind === "member") {
      throw problem(409, "already_member", "أنت مسجّل الدخول بالفعل.", "You are already signed in.");
    }
    const nameProblem = checkName(input.name);
    if (nameProblem) throw invalidField("name", nameProblem);
    const emailProblem = checkEmail(input.email);
    if (emailProblem) throw invalidField("email", emailProblem);
    if (checkEmail(input.email, { demo: true })) {
      throw problem(
        422,
        "demo_email_only",
        "النسخة التجريبية تقبل بريدًا على example.com فقط.",
        "The demo only accepts addresses on example.com.",
      );
    }
    const passwordProblem = checkNewPassword(input.password);
    if (passwordProblem) throw invalidField("password", passwordProblem);
    if (!input.acceptance?.terms || !input.acceptance.termsVersion) throw invalidField("acceptance", "required");
    const email = normalizeEmail(input.email);
    if (accountsTable.byEmail(email)) {
      throw problem(409, "email_taken", "تعذّر إنشاء حساب بهذا البريد.", "An account cannot be created with this e-mail.");
    }

    const at = new Date().toISOString();
    const user: User = {
      id: guest?.id ?? crypto.randomUUID(),
      kind: "member",
      name: sampleContact[input.locale].name,
      email,
      emailVerified: false,
      phone: input.phone && cleanText(input.phone) ? sampleContact[input.locale].phone : null,
      locale: input.locale,
      marketingConsent: input.marketingConsent === true,
      createdAt: guest?.createdAt ?? at,
    };
    const salt = randomToken();
    accountsTable.save({
      user,
      salt,
      digest: await digestOf(input.password, salt),
      parked: { ticketOrders: [], pitchBookings: [] },
    });
    const consent = { userId: user.id, granted: true, locale: input.locale, at };
    consentsTable.add({ ...consent, kind: "terms", version: input.acceptance.termsVersion });
    if (input.acceptance.dataTransfer) {
      consentsTable.add({ ...consent, kind: "dataTransfer", version: input.acceptance.termsVersion });
    }
    if (user.marketingConsent) consentsTable.add({ ...consent, kind: "marketing", version: null });
    setCurrentUser(user);
    mailboxTable.send("verifyEmail", user.id);
    return { user };
  },

  async login({ email, password }) {
    await mockDelay();
    const row = accountsTable.byEmail(normalizeEmail(email));
    if (!row || (await digestOf(password, row.salt)) !== row.digest) throw badCredentials();
    const previous = currentUser();
    if (previous?.id === row.user.id) return { user: row.user };
    parkSession(previous);
    const carried = previous?.kind === "guest" ? sessionBookings() : { ticketOrders: [], pitchBookings: [] };
    setSessionBookings({
      ticketOrders: [...row.parked.ticketOrders, ...carried.ticketOrders],
      pitchBookings: [...row.parked.pitchBookings, ...carried.pitchBookings],
    });
    setCurrentUser(row.user);
    return { user: row.user };
  },

  async logout() {
    await mockDelay(120);
    endSession();
  },

  async forgotPassword(email) {
    await mockDelay();
    // Same answer either way: the caller cannot tell whether the address is known.
    const row = accountsTable.byEmail(normalizeEmail(email));
    if (row) mailboxTable.send("resetPassword", row.user.id);
  },

  async resetPassword({ userId, token, newPassword }) {
    await mockDelay();
    const passwordProblem = checkNewPassword(newPassword);
    if (passwordProblem) throw invalidField("newPassword", passwordProblem);
    const row = accountsTable.byId(userId);
    if (!row || !mailboxTable.redeem("resetPassword", userId, token)) throw badToken();
    const salt = randomToken();
    accountsTable.save({ ...row, salt, digest: await digestOf(newPassword, salt) });
    // As on the server: a new password ends every session and the calendar link.
    feedTable.write(null);
    if (currentUser()?.id === userId) endSession();
  },

  async verifyEmail({ userId, token }) {
    await mockDelay();
    const row = accountsTable.byId(userId);
    if (!row || !mailboxTable.redeem("verifyEmail", userId, token)) throw badToken();
    const user = { ...row.user, emailVerified: true };
    accountsTable.save({ ...row, user });
    if (currentUser()?.id === userId) setCurrentUser(user);
  },

  async resendVerification() {
    await mockDelay();
    const user = requireUser();
    if (user.kind === "member" && !user.emailVerified) mailboxTable.send("verifyEmail", user.id);
  },

  async mailbox() {
    return mailboxTable
      .all()
      .filter((message) => !message.used)
      .map(({ id, kind, path, at }) => ({ id, kind, path, at }));
  },
};
