import { z } from "zod";

/**
 * Checks the environment when the site is configured, so a wrong value stops the build
 * instead of surfacing in production. Imported by next.config.ts.
 */
const optionalText = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().min(2).optional(),
);

const schema = z.object({
  API_INTERNAL_URL: z.url({ protocol: /^https?$/ }).default("http://127.0.0.1:5320"),
  NEXT_PUBLIC_API_MODE: z.enum(["live", "mock"]).default("live"),
  NEXT_PUBLIC_SITE_URL: z.url({ protocol: /^https?$/ }).default("http://localhost:5300"),
  REVALIDATE_SECRET: optionalText,
  SITE_OPERATOR_NAME: optionalText,
  SITE_CONTACT_EMAIL: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
    z.email().optional(),
  ),
  SITE_HOSTING_COUNTRY: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
    z
      .string()
      .regex(/^[A-Z]{2}$/)
      .optional(),
  ),
});

export type SiteEnv = z.infer<typeof schema> & {
  /** True when the configured address is one other people can open. */
  isPublic: boolean;
};

const shortestSecret = 32;
const localHosts = /^(localhost|127\.0\.0\.1|\[::1\]|.*\.localhost)$/;

export function parseEnv(source: Record<string, string | undefined>): SiteEnv {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    throw new Error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
  }
  const env = parsed.data;
  const isPublic = !localHosts.test(new URL(env.NEXT_PUBLIC_SITE_URL).hostname);
  if (isPublic) {
    // The legal pages must name who runs the site and how to reach them.
    const missing = (["SITE_OPERATOR_NAME", "SITE_CONTACT_EMAIL", "SITE_HOSTING_COUNTRY"] as const).filter(
      (name) => !env[name],
    );
    if (missing.length > 0) {
      throw new Error(
        `A public site (${env.NEXT_PUBLIC_SITE_URL}) needs ${missing.join(", ")}: they appear on the privacy and contact pages.`,
      );
    }
    if (env.REVALIDATE_SECRET && env.REVALIDATE_SECRET.length < shortestSecret) {
      throw new Error(`REVALIDATE_SECRET needs at least ${shortestSecret} characters on a public site.`);
    }
  }
  return { ...env, isPublic };
}
