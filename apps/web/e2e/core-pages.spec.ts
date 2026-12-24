import { expect, test } from "@playwright/test";
import ar from "../src/i18n/ar";
import en from "../src/i18n/en";
import { TERMS_VERSION } from "../src/lib/legal";

const legalPages = ["terms", "privacy", "cancellation", "cookies", "contact"] as const;
const languages = [
  ["ar", ar],
  ["en", en],
] as const;

test("the home page leads to both kinds of booking", async ({ page }) => {
  for (const [locale, dict] of languages) {
    await page.goto(`/${locale}`);
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1 })).toHaveText(dict.common.tagline);
    await expect(main.getByRole("link", { name: dict.home.hero.seat })).toHaveAttribute("href", `/${locale}/matches`);
    await expect(main.getByRole("link", { name: dict.home.hero.pitch })).toHaveAttribute("href", `/${locale}/pitches`);
    await expect(main.locator("#how ol > li")).toHaveCount(4);
  }
});

test("both booking buttons are visible on opening the home page on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/ar");
  const bar = await page.getByRole("navigation", { name: ar.common.nav.main }).boundingBox();
  for (const name of [ar.home.hero.seat, ar.home.hero.pitch]) {
    const button = await page.getByRole("main").getByRole("link", { name }).boundingBox();
    expect(button!.y + button!.height).toBeLessThan(bar!.y);
  }
});

for (const name of legalPages) {
  test(`/${name} states its version and has no gaps in its text`, async ({ page }) => {
    for (const [locale, dict] of languages) {
      await page.goto(`/${locale}/${name}`);
      const main = page.getByRole("main");
      await expect(main.getByRole("heading", { level: 1 })).toHaveText(dict.legal[name].title);
      await expect(main).toContainText(TERMS_VERSION);
      await expect(main.getByRole("heading", { level: 2 })).toHaveText(dict.legal[name].sections.map((s) => s.title));
      expect(await main.innerText()).not.toMatch(/[{}]|undefined/);
    }
  });
}

test("a link to a part of a legal page stops below the header", async ({ page }) => {
  await page.goto("/ar/privacy#rights");
  const heading = page.getByRole("heading", { level: 2, name: ar.legal.privacy.sections.find((s) => s.id === "rights")!.title });
  await expect(heading).toBeInViewport();
  const header = await page.getByRole("banner").boundingBox();
  expect((await heading.boundingBox())!.y).toBeGreaterThanOrEqual(header!.y + header!.height);
});

for (const path of ["", ...legalPages.map((name) => `/${name}`), "/no-such-page"]) {
  test(`${path || "the home page"} never scrolls sideways on the narrowest phones, even with larger text`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    for (const [locale] of languages) {
      await page.goto(`/${locale}${path}`);
      await page.addStyleTag({ content: "html { font-size: 130% !important }" });
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(extra, `/${locale}${path}`).toBeLessThanOrEqual(0);
    }
  });
}

test("strangers cannot clear the cache, and the address is not a page", async ({ request }) => {
  const answer = await request.post("/internal/revalidate", {
    headers: { Authorization: "Bearer a-guess" },
    data: { tags: ["pitches"] },
    maxRedirects: 0,
  });
  // 404 where the site has no secret, 401 where it has one.
  expect([401, 404]).toContain(answer.status());
  expect(answer.headers()["x-robots-tag"]).toBe("noindex");
  expect(answer.headers()["cache-control"]).toBe("no-store");
});

test("the staff panel and the development tools have no address on this site", async ({ request }) => {
  const closed = ["/api/dev/mailbox", "/api/dev/totp", "/api/panel/v1/auth/session", "/api/health/ready"];
  for (const path of [...closed, "/api/app/%2e%2e/dev/mailbox", "/api/app/v1/../../panel/v1/auth/session"]) {
    const answer = await request.get(path);
    expect(answer.status(), path).toBe(404);
    // The site's own answer, not one that the API gave.
    expect(answer.headers()["content-security-policy"], path).toContain("script-src 'self'");
  }
  expect((await request.post("/api/panel/v1/auth/login", { data: {} })).status()).toBe(404);
});

test("browsing sets no cookie, stores nothing and asks no other site for anything", async ({ page, context }) => {
  const foreign: string[] = [];
  const problems: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith("http") && url.origin !== new URL(page.url()).origin && page.url() !== "about:blank") {
      foreign.push(request.url());
    }
  });
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  page.on("pageerror", (error) => problems.push(error.message));
  for (const path of ["/ar", "/en", ...legalPages.map((name) => `/ar/${name}`)]) {
    await page.goto(path, { waitUntil: "load" });
  }
  expect(foreign).toEqual([]);
  expect(problems).toEqual([]);
  expect(await context.cookies()).toEqual([]);
  // `mq-mock:` is the pretend server's memory; the real site has none.
  const stored = await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]);
  expect(stored.filter((key) => !key.startsWith("mq-mock:"))).toEqual([]);
});

test.describe("search engines", () => {
  test("may list the home and legal pages, and the home page says it is a demo", async ({ page }) => {
    for (const path of ["", "/privacy"]) {
      await page.goto(`/en${path}`);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "index, follow");
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`/en${path}$`));
      await expect(page.locator('link[rel="alternate"][hreflang="ar"]')).toHaveAttribute("href", new RegExp(`/ar${path}$`));
      await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
    }
    await page.goto("/ar");
    await expect(page).toHaveTitle(new RegExp(ar.common.demo.badge));
    await page.goto("/en");
    await expect(page).toHaveTitle(new RegExp(en.common.demo.badge));
  });

  test("are told to leave out everything made up or personal", async ({ request }) => {
    for (const path of ["/ar/matches", "/en/pitches/any", "/ar/bookings", "/en/account"]) {
      const response = await request.get(path);
      expect(response.headers()["x-robots-tag"], path).toBe("noindex");
    }
    const map = await (await request.get("/sitemap.xml")).text();
    const listed = [...map.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname).sort();
    const expected = ["", ...legalPages.map((name) => `/${name}`)].flatMap((path) => [`/ar${path}`, `/en${path}`]).sort();
    expect(listed).toEqual(expected);
  });

  test("get a share picture in each language", async ({ page, request }) => {
    for (const [locale] of languages) {
      await page.goto(`/${locale}`);
      const src = await page.locator('meta[property="og:image"]').getAttribute("content");
      const response = await request.get(new URL(src!).pathname);
      expect(response.headers()["content-type"]).toBe("image/jpeg");
    }
  });
});

test("every page carries the security headers", async ({ request }) => {
  const headers = (await request.get("/ar")).headers();
  expect(headers["content-security-policy"]).toContain("default-src 'self'");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["x-powered-by"]).toBeUndefined();
});

test("a page that does not exist says so in the tab too, in its language", async ({ page }) => {
  for (const [locale, dict] of languages) {
    const response = await page.goto(`/${locale}/no-such-page`);
    expect(response?.status()).toBe(404);
    await expect(page).toHaveTitle(`${dict.common.errors.notFoundName} | ${dict.common.siteName}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(dict.common.errors.notFoundTitle);
  }
});

test("a page that fails keeps the site around it and tells nothing about the failure", async ({ page }) => {
  for (const [locale, dict] of languages) {
    await page.goto(`/${locale}/ui-kit/crash`);
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1 })).toHaveText(dict.common.errors.crashTitle);
    await expect(main.getByRole("button", { name: dict.common.actions.retry })).toBeVisible();
    await expect(page.getByRole("banner")).toBeVisible();
    expect(await page.content()).not.toContain("as it should");
  }
});

test("even a broken frame leaves a page that can be tried again", async ({ page }) => {
  // A name the header cannot draw: the layout itself fails, and with it everything around the page.
  await page.addInitScript(() => localStorage.setItem("mq-mock:user", '{"id":"1","kind":"member","name":{"not":"text"}}'));
  for (const [locale, dict] of languages) {
    await page.goto(`/${locale}/terms`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(dict.common.errors.crashTitle);
    await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
    await expect(page).toHaveTitle(dict.common.errors.crashTitle);
    await expect(page.getByRole("button", { name: dict.common.actions.retry })).toBeVisible();
  }
});

test("the demo asks for no name or phone, and promises none in particular", async ({ page }) => {
  for (const [locale, dict] of languages) {
    await page.goto(`/${locale}/ui-kit`);
    await expect(page.getByText(dict.common.contact.demoTitle)).toBeVisible();
    await expect(page.locator("[name=name], [name=phone]")).toHaveCount(0);
  }
  // A deployment that keeps real details asks for them.
  await page.evaluate(() => localStorage.setItem("mq-mock:session-config", '{"demo":false}'));
  await page.reload();
  await expect(page.locator("[name=phone]")).toBeEditable();
  await expect(page.getByText(en.common.contact.demoTitle)).toHaveCount(0);
});
