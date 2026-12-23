/** Accounts and sessions, exactly as in docs/api-contract.md sections 1 and 2. */

export type User = {
  id: string;
  kind: "guest" | "member";
  name: string | null;
  email: string | null;
  emailVerified: boolean;
  /** E.164 */
  phone: string | null;
  locale: "ar" | "en";
  marketingConsent: boolean;
  createdAt: string;
};

export type Acceptance = { terms: true; termsVersion: string; dataTransfer?: boolean };

export type RegisterInput = {
  name: string;
  email: string;
  password: string;
  phone?: string;
  locale: "ar" | "en";
  acceptance: Acceptance;
  marketingConsent?: boolean;
};

export type LoginInput = { email: string; password: string };
export type ResetInput = { userId: string; token: string; newPassword: string };
export type VerifyInput = { userId: string; token: string };

/** A message the server would have e-mailed; only the mock has a mailbox to show. */
export type MailboxMessage = {
  id: string;
  kind: "verifyEmail" | "resetPassword";
  /** Site path without the locale; the secret part travels in the fragment. */
  path: string;
  at: string;
};

export interface AuthApi {
  register(input: RegisterInput): Promise<{ user: User }>;
  login(input: LoginInput): Promise<{ user: User }>;
  logout(): Promise<void>;
  forgotPassword(email: string): Promise<void>;
  resetPassword(input: ResetInput): Promise<void>;
  verifyEmail(input: VerifyInput): Promise<void>;
  resendVerification(): Promise<void>;
  /** Newest first. Always empty when talking to the real server. */
  mailbox(): Promise<MailboxMessage[]>;
}
