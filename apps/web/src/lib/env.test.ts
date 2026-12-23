import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";
import { contentSecurityPolicy, securityHeaders } from "./security-headers";

const operator = { SITE_OPERATOR_NAME: "Operator", SITE_CONTACT_EMAIL: "hello@example.com", SITE_HOSTING_COUNTRY: "DE" };

describe("parseEnv", () => {
  it("runs on a developer's machine without operator details", () => {
    expect(parseEnv({ SITE_OPERATOR_NAME: "" })).toMatchObject({ NEXT_PUBLIC_API_MODE: "live", isPublic: false });
  });

  it("refuses a public address without the operator's details, naming what is missing", () => {
    const build = () => parseEnv({ NEXT_PUBLIC_SITE_URL: "https://example.com", SITE_OPERATOR_NAME: "Operator" });
    expect(build).toThrow(/SITE_CONTACT_EMAIL, SITE_HOSTING_COUNTRY/);
    expect(parseEnv({ NEXT_PUBLIC_SITE_URL: "https://example.com", ...operator }).isPublic).toBe(true);
  });

  it("refuses a short secret on a public site, without repeating it", () => {
    const build = (secret: string) =>
      parseEnv({ NEXT_PUBLIC_SITE_URL: "https://example.com", ...operator, REVALIDATE_SECRET: secret });
    expect(() => build("too-short")).toThrow(/^REVALIDATE_SECRET needs at least 32 characters on a public site\.$/);
    expect(build("x".repeat(32)).REVALIDATE_SECRET).toHaveLength(32);
    expect(build("").REVALIDATE_SECRET).toBeUndefined();
    expect(parseEnv({ REVALIDATE_SECRET: "too-short" }).REVALIDATE_SECRET).toBe("too-short");
  });

  it("refuses values that cannot work", () => {
    expect(() => parseEnv({ NEXT_PUBLIC_API_MODE: "demo" })).toThrow(/NEXT_PUBLIC_API_MODE/);
    expect(() => parseEnv({ API_INTERNAL_URL: "localhost:5320" })).toThrow(/API_INTERNAL_URL/);
  });
});

describe("security headers", () => {
  it("allows no other origin, and no eval outside development", () => {
    const policy = contentSecurityPolicy({ https: true, development: false });
    expect(policy).not.toMatch(/https?:|\*|unsafe-eval/);
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("upgrade-insecure-requests");
  });

  it("asks for HTTPS only where the site has it", () => {
    const names = (https: boolean) => securityHeaders({ https, development: false }).map((h) => h.key);
    expect(names(true)).toContain("Strict-Transport-Security");
    expect(names(false)).not.toContain("Strict-Transport-Security");
  });
});
