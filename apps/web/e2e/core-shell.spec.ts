import { expect, test, type Page } from "@playwright/test";
import ar from "../src/i18n/ar/common";
import arAuth from "../src/i18n/ar/auth";
import en from "../src/i18n/en/common";
import arHome from "../src/i18n/ar/home";
import enHome from "../src/i18n/en/home";
import { plainTitle } from "../src/components/ui/words";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 768;

test.describe("language", () => {
  for (const [language, expected] of [
    ["en-GB", "/en"],
    ["ar-EG", "/ar"],
    ["fr-FR", "/ar"],
  ] as const) {
    test.describe(`a browser set to ${language}`, () => {
      test.use({ locale: language });

      test(`goes to ${expected}, then to the chosen language`, async ({ page, context }) => {
        await page.goto("/");
        expect(new URL(page.url()).pathname).toBe(expected);
        await context.addCookies([{ name: "mq_locale", value: "en", url: page.url() }]);
        await page.goto("/privacy");
        expect(new URL(page.url()).pathname).toBe("/en/privacy");
      });
    });
  }

  test("switching keeps the page and its filters, and is remembered", async ({ page, context }) => {
    await page.goto("/ar/privacy?x=1");
    // A phone has it in the account menu.
    if (isPhone(page)) await page.getByRole("banner").getByRole("button").last().click();
    await page.getByRole("link", { name: ar.nav.languageHint }).last().click();
    await expect(page).toHaveURL(/\/en\/privacy\?x=1$/);
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.getByRole("heading", { level: 1, name: en.footer.privacy })).toBeVisible();
    const cookie = (await context.cookies()).find(({ name }) => name === "mq_locale");
    expect(cookie).toMatchObject({ value: "en", sameSite: "Lax" });
  });

  test("the link knows the page and its filters before the application has loaded", async ({ page, context }) => {
    await page.route(/_next\/static\/.*\.js/, (route) => route.abort());
    // The second address is one that no page was prerendered for: its link says /en on its own.
    // Without the application a phone has the link at the end of the home page only.
    for (const path of isPhone(page) ? ["?x=1"] : ["/privacy?x=1", "/matches/no-such-match?x=1"]) {
      await context.clearCookies();
      await page.goto(`/ar${path}`);
      await page.getByRole("link", { name: ar.nav.languageHint }).last().click();
      await expect(page).toHaveURL(`/en${path}`);
      expect((await context.cookies()).find(({ name }) => name === "mq_locale")?.value).toBe("en");
    }
  });
});

test.describe("navigation", () => {
  test("the main sections are one press away on every size", async ({ page }) => {
    await page.goto("/ar/terms");
    const nav = page.getByRole("navigation", { name: ar.nav.main });
    await expect(nav).toHaveCount(1);
    await expect(nav.getByRole("link")).toHaveCount(isPhone(page) ? 5 : 4);
    await nav.getByRole("link", { name: ar.nav.matches }).click();
    await expect(page).toHaveURL(/\/ar\/matches$/);
    await expect(nav.getByRole("link", { name: ar.nav.matches })).toHaveAttribute("aria-current", "page");
  });

  test("the phone's bar stays within reach and hides nothing at the end of a page", async ({ page }) => {
    test.skip(!isPhone(page), "phones only");
    const bar = page.getByRole("navigation", { name: en.nav.main });
    // The home page ends with the footer, the others with their own last lines.
    for (const [path, last] of [
      ["/en", page.getByRole("contentinfo").getByRole("link", { name: en.footer.contact })],
      ["/en/privacy", page.locator("#main section:visible").last()],
    ] as const) {
      await page.goto(path);
      await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight }));
      const [bottom, end] = [(await bar.boundingBox())!, (await last.boundingBox())!];
      expect(bottom.y + bottom.height, path).toBeCloseTo(page.viewportSize()!.height, 0);
      expect(end.y + end.height, path).toBeLessThanOrEqual(bottom.y);
    }
  });

  test("the phone's bar is out of the way while a field is typed in", async ({ page }) => {
    test.skip(!isPhone(page), "phones only");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/ar/login");
    const nav = page.locator("[data-shell=bottom-nav]");
    const height = () => page.evaluate(() => document.documentElement.scrollHeight);
    const email = page.getByLabel(arAuth.fields.email);
    await expect(nav).toBeVisible();
    const before = await height();

    await email.focus();
    await expect(nav).toBeHidden();
    expect(await height()).toBe(before);
    await page.getByLabel(arAuth.fields.password, { exact: true }).focus();
    await expect(nav).toBeHidden();

    await page.locator(":focus").blur();
    await expect(nav).toBeVisible();
    expect(await height()).toBe(before);

    // Leaving the page from a field brings it back as well.
    await email.focus();
    await expect(nav).toBeHidden();
    await page.getByRole("banner").getByRole("link", { name: ar.actions.back }).click();
    await expect(page).toHaveURL(/\/ar$/);
    await expect(nav).toBeVisible();
  });

  test("only fields that open a keyboard hide the phone's bar", async ({ page }) => {
    test.skip(!isPhone(page), "phones only");
    await page.goto("/en/ui-kit");
    const nav = page.locator("[data-shell=bottom-nav]");
    const main = page.locator("#main");
    for (const field of ["input[type=search]", "input[type=password]", "textarea"]) {
      await main.locator(field).first().focus();
      await expect(nav, field).toBeHidden();
    }
    for (const field of ["input[type=checkbox]", "input[type=radio]", "select", "input[readonly]", "button"]) {
      await main.locator(`${field}:not(:disabled)`).first().focus();
      await expect(nav, field).toBeVisible();
    }
  });

  test("pages change softly inside the site, and a first load does not animate", async ({ page }) => {
    await page.goto("/en/matches");
    const href = await page.locator('#main a[href^="/en/matches/"]').first().getAttribute("href");
    const { pathname } = new URL(href!, page.url());
    // React's script for late sections acts on these marks, and drops a rejected promise when the
    // tab is hidden.
    for (const path of [pathname, `${pathname}/seats`, pathname.replace("/matches/", "/checkout/tickets/")]) {
      const html = await (await page.request.get(path)).text();
      expect(/ vt-(enter|exit|share)="/.test(html), path).toBe(false);
    }

    await page.evaluate(() => {
      const start = document.startViewTransition.bind(document);
      document.startViewTransition = (...args) => {
        document.documentElement.dataset.moved = "";
        return start(...args);
      };
    });
    if (isPhone(page)) await page.getByRole("banner").getByRole("button").last().click();
    const links = page.getByRole(isPhone(page) ? "banner" : "contentinfo");
    await links.getByRole("link", { name: en.footer.terms }).click();
    await expect(page).toHaveURL(/\/en\/terms$/);
    await expect(page.locator("html")).toHaveAttribute("data-moved");
  });

  for (const locale of ["ar", "en"] as const) {
    test(`nothing goes blank half way through a page change (${locale})`, async ({ page }) => {
      await page.goto(`/${locale}/privacy`);
      await page.evaluate(() => {
        const start = document.startViewTransition.bind(document);
        document.startViewTransition = (...args) => {
          const transition = start(...args);
          // Held at the point where the old page has gone and the new one is in.
          void transition.ready.then(() => {
            for (const animation of document.getAnimations()) {
              const { pseudoElement } = animation.effect as KeyframeEffect;
              if (!pseudoElement?.startsWith("::view-transition")) continue;
              animation.pause();
              animation.currentTime = 200;
            }
            document.documentElement.dataset.held = "";
          });
          return transition;
        };
      });
      const { nav } = { ar, en }[locale];
      await page.getByRole("navigation", { name: nav.main }).getByRole("link", { name: nav.matches }).click();
      await expect(page.locator("html")).toHaveAttribute("data-held");

      const picture = (await page.screenshot({ animations: "allow" })).toString("base64");
      const ink = await page.evaluate(async (data) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = new OffscreenCanvas(innerWidth, innerHeight);
        const context = canvas.getContext("2d")!;
        context.drawImage(image, 0, 0, innerWidth, innerHeight);
        const count = (top: number, bottom: number) => {
          const { data: dots } = context.getImageData(0, top, innerWidth, bottom - top);
          let dark = 0;
          for (let i = 0; i < dots.length; i += 4) if (dots[i]! + dots[i + 1]! + dots[i + 2]! < 330) dark++;
          return dark;
        };
        const header = document.querySelector("[data-shell=header]")!.getBoundingClientRect();
        const bar = document.querySelector("[data-shell=bottom-nav]")!.getBoundingClientRect();
        return {
          header: count(Math.ceil(header.top), Math.floor(header.bottom)),
          page: count(Math.ceil(header.bottom) + 4, Math.floor(bar.height ? bar.top : innerHeight)),
          bar: bar.height ? count(Math.ceil(bar.top) + 2, innerHeight) : null,
        };
      }, picture);
      expect(ink.header).toBeGreaterThan(100);
      expect(ink.page).toBeGreaterThan(100);
      if (isPhone(page)) expect(ink.bar).toBeGreaterThan(100);
    });
  }

  test("the site's frame comes back after an immersive page", async ({ page }) => {
    await page.goto("/en/ui-kit");
    const footer = page.getByRole("contentinfo");
    const nav = page.getByRole("navigation", { name: en.nav.main });
    await page.getByRole("link", { name: "Immersive page" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Immersive page" })).toBeVisible();
    await expect(footer).toBeHidden();
    if (isPhone(page)) await expect(nav).toBeHidden();

    // Next keeps the page that was left in the document, hidden, mark and all.
    await page.getByRole("link", { name: "Back to the kit" }).click();
    await expect(page).toHaveURL(/\/ui-kit$/);
    await expect(footer).toBeVisible();
    await expect(nav).toBeVisible();

    await page.goBack();
    await expect(page.getByRole("heading", { level: 1, name: "Immersive page" })).toBeVisible();
    await expect(footer).toBeHidden();
  });

  test("a phone's inner pages have the way back and their title in the bar at the top", async ({ page }) => {
    test.skip(!isPhone(page), "phones only");
    const bar = page.getByRole("banner");
    const back = bar.getByRole("link", { name: ar.actions.back });
    const logo = bar.getByRole("link", { name: ar.siteName });

    // Opened from outside the site: back is the page above.
    await page.goto("/ar/account");
    await expect(bar.getByText(ar.pages.account)).toBeVisible();
    await expect(logo).toBeHidden();
    await expect(page.getByRole("contentinfo")).toBeHidden();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await back.click();
    await expect(page).toHaveURL(/\/ar$/);
    await expect(logo).toBeVisible();
    await expect(back).toHaveCount(0);

    // Opened from a page of the site: back is that page, as it was left.
    await page.goto("/ar/matches?view=calendar");
    await bar.getByRole("button").last().click();
    await bar.getByRole("link", { name: ar.footer.terms }).click();
    await expect(page).toHaveURL(/\/ar\/terms$/);
    await expect(bar.getByText(ar.footer.terms, { exact: true })).toBeVisible();
    await back.click();
    await expect(page).toHaveURL(/\/ar\/matches\?view=calendar$/);
  });

  test("a phone on its side can press what the first screen shows", async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    for (const path of ["/ar/matches", "/en/pitches"]) {
      await page.goto(path);
      const covered = await page.locator("#main").evaluate((main) =>
        [...main.querySelectorAll<HTMLElement>("a, button")].flatMap((link) => {
          const box = link.getBoundingClientRect();
          const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
          if (!box.width || x < 0 || x > innerWidth || y < 0 || y > innerHeight - 80) return [];
          const top = document.elementFromPoint(x, y);
          return top && (link.contains(top) || top.closest("[data-shell=bottom-nav]")) ? [] : [link.innerText];
        }),
      );
      expect(covered, path).toEqual([]);
    }
  });

  test("a browser asks before it shows a page it has kept", async ({ page }) => {
    for (const path of ["/ar", "/en/matches", "/ar/terms"]) {
      const answer = await page.request.get(path);
      expect(answer.headers()["cache-control"], path).toBe("private, no-cache");
    }
  });

  test("the first Tab offers to skip to the content", async ({ page }) => {
    await page.goto("/en/terms");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: en.skipToContent });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press("Enter");
    await expect(page.locator("#main")).toBeFocused();
  });

  test("the footer reaches every legal page", async ({ page }) => {
    await page.goto("/ar");
    const links = page.getByRole("contentinfo").getByRole("link");
    for (const name of ["terms", "privacy", "cancellation", "cookies", "contact"] as const) {
      await expect(links.filter({ hasText: ar.footer[name] })).toHaveAttribute("href", `/ar/${name}`);
    }
  });
});

test.describe("no connection", () => {
  test("a bar over the header says so, and nothing can be confirmed until it is back", async ({ page, context }) => {
    await page.goto("/en/ui-kit");
    const bar = page.getByRole("banner").or(page.getByRole("status")).getByText(en.errors.offline);
    const pay = page.getByRole("button", { name: /^Confirm booking/ }).first();
    await expect(pay).toBeEnabled();
    await expect(bar).toHaveCount(0);

    await context.setOffline(true);
    await expect(bar).toBeInViewport();
    await expect(pay).toBeDisabled();
    // It stays on top while the page scrolls, and the header's links stay clear of it.
    await pay.scrollIntoViewIfNeeded();
    await expect(bar).toBeInViewport();
    const home = await page.getByRole("banner").getByRole("link", { name: en.siteName }).boundingBox();
    expect(home!.y).toBeGreaterThanOrEqual((await bar.boundingBox())!.y + 20);

    await context.setOffline(false);
    await expect(bar).toHaveCount(0);
    await expect(pay).toBeEnabled();
  });
});

test.describe("the sign-in pages", () => {
  test("stand in a box of their own on wide screens, and on the page itself on a phone", async ({ page }) => {
    for (const path of ["login", "register", "forgot-password", "reset-password", "verify-email"]) {
      await page.goto(`/en/${path}`);
      const box = page.locator("#main > div");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const { width } = (await box.boundingBox())!;
      const border = await box.evaluate((element) => getComputedStyle(element).borderTopWidth);
      if (isPhone(page)) {
        expect(border, path).toBe("0px");
        expect(width, path).toBeGreaterThan(page.viewportSize()!.width - 40);
      } else {
        expect(border, path).toBe("1px");
        expect(width, path).toBe(440);
      }
    }
  });
});

test.describe("the phone's scale", () => {
  test.beforeEach(({ page }) => test.skip(!isPhone(page), "from tablets up the pages have the sizes of a desk"));

  test("keeps text, headings, buttons and pictures small", async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width: 360, height: 640 });
    const match = "/matches/oasis-falcons-marsa-stars";
    for (const path of ["", "/matches", match, "/pitches/nakheel-5", "/bookings", "/login", "/register", "/privacy", "/nope"]) {
      await page.goto(`/ar${path}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const found = await page.evaluate(() => {
        const seen = { text: 0, heading: 0, button: 0, picture: 0 };
        const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (words.nextNode()) {
          const parent = words.currentNode.parentElement!;
          if (!words.currentNode.textContent!.trim() || !parent.checkVisibility() || parent.closest(".font-score")) continue;
          const { fontSize, fontWeight } = getComputedStyle(parent);
          if (parent.closest("h1, h2, h3")) seen.heading = Math.max(seen.heading, parseFloat(fontSize));
          else if (Number(fontWeight) < 700) seen.text = Math.max(seen.text, parseFloat(fontSize));
        }
        for (const button of document.querySelectorAll("main .action.press")) {
          seen.button = Math.max(seen.button, button.getBoundingClientRect().height);
        }
        for (const picture of document.querySelectorAll("main img")) {
          const { top, height } = picture.getBoundingClientRect();
          if (top < innerHeight) seen.picture = Math.max(seen.picture, height / innerHeight);
        }
        return seen;
      });
      expect(found.text, `text on ${path}`).toBeLessThanOrEqual(13);
      expect(found.heading, `headings on ${path}`).toBeLessThanOrEqual(23);
      expect(found.button, `buttons on ${path}`).toBeLessThanOrEqual(40.5);
      expect(found.picture, `pictures on ${path}`).toBeLessThanOrEqual(1 / 3);
    }
  });

  test("still gives a finger 44px on what it draws smaller", async ({ page }) => {
    await page.goto("/en/ui-kit");
    const small = page.locator(
      ":is(#buttons, #badges) :is(a, button):enabled:not([aria-label]), #buttons a, #choices :is([role=tab], label:has([type=radio].sr-only), a)",
    );
    expect(await small.count()).toBeGreaterThan(10);
    for (const control of await small.all()) {
      const missed = await control.evaluate((element) => {
        element.scrollIntoView({ block: "center" });
        const box = element.getBoundingClientRect();
        const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
        // Just inside the 44px, over the control's own edge where it is drawn lower than that.
        return [y - 21.5, y + 21.5].filter((edge) => !element.contains(document.elementFromPoint(x, edge)));
      });
      expect(missed, await control.innerText()).toEqual([]);
    }
  });
});

test.describe("unknown addresses", () => {
  for (const [locale, t, home] of [
    ["ar", ar, arHome],
    ["en", en, enHome],
  ] as const) {
    test(`answer 404 inside the site, in the right language (${locale})`, async ({ page }) => {
      const response = await page.goto(`/${locale}/no/such/page`);
      expect(response?.status()).toBe(404);
      await expect(page.getByRole("heading", { level: 1, name: t.errors.notFoundTitle })).toBeVisible();
      await page.getByRole("main").getByRole("link", { name: t.errors.notFoundAction }).click();
      await expect(page).toHaveURL(new RegExp(`/${locale}$`));
      await expect(page.getByRole("heading", { level: 1, name: plainTitle(home.hero.title) })).toBeVisible();
    });
  }
});

test("the header fits with larger text", async ({ page }) => {
  for (const locale of ["ar", "en"]) {
    await page.goto(`/${locale}/terms`);
    await page.addStyleTag({ content: "html { font-size: 130% !important }" });
    for (const width of [320, 360, 390, 768, 1024, 1100, 1296, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      const extra = await page.evaluate(() => {
        const row = document.querySelector("[data-shell=header] .shell > div")!;
        return [document.documentElement.scrollWidth - window.innerWidth, row.scrollWidth - row.clientWidth];
      });
      expect(Math.max(...extra), `${locale} at ${width}`).toBeLessThanOrEqual(0);
    }
  }
});

test("ten minutes that start now never read 10:01", async ({ page }) => {
  await page.goto("/en/ui-kit");
  const start = page.getByRole("button", { name: "Start ten minutes" });
  await expect(page.locator("#time")).not.toContainText("––:––");
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    const look = () => {
      const text = document.querySelector("#time button + [role=timer]")?.textContent;
      if (text) seen.push(text);
      requestAnimationFrame(look);
    };
    look();
  });
  // The page's clock ticks once a second: press at different moments between two ticks.
  for (let press = 0; press < 8; press++) {
    await start.click();
    await page.waitForTimeout(1130);
  }
  const seen = await page.evaluate(() => [...new Set((window as unknown as { seen: string[] }).seen)].sort());
  expect(seen).toContain("10:00");
  expect(seen.filter((text) => text > "10:00")).toEqual([]);
});
