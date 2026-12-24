import { expect, test } from "@playwright/test";

/*
 * On a slow connection the page is read in the device's own font first. styles/fallback-fonts.css
 * scales that font so that nothing moves when the site's arrives. Here the font files are held
 * back until the page is painted and still, which is the worst case, and what moves is added up.
 */
test.skip(!["darwin", "win32"].includes(process.platform), "Measured with the fonts of macOS and Windows");

for (const path of ["/ar", "/ar/matches", "/ar/pitches", "/ar/terms", "/en/matches", "/en/terms"]) {
  test(`${path} stays still when its font arrives`, async ({ page }) => {
    await page.setViewportSize({ width: (page.viewportSize()?.width ?? 0) < 768 ? 390 : 1440, height: 844 });
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(/\.woff2/, async (route) => {
      await held;
      await route.continue();
    });
    await page.goto(path, { waitUntil: "commit" });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("main").getByRole("listitem").first()).toBeVisible();
    await page.waitForTimeout(1000);

    const moved = page.evaluate(async () => {
      let total = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) total += (entry as PerformanceEntry & { value: number }).value;
      }).observe({ type: "layout-shift" });
      const before = performance.now();
      while (!document.fonts.check('16px "IBM Plex Sans Arabic"', "سلام abc") && performance.now() - before < 10_000)
        await new Promise((resolve) => setTimeout(resolve, 50));
      await new Promise((resolve) => setTimeout(resolve, 500));
      return { total, arrived: document.fonts.check('16px "IBM Plex Sans Arabic"', "سلام abc") };
    });
    release();
    const { total, arrived } = await moved;
    expect(arrived).toBe(true);
    expect(total).toBeLessThan(0.05);
  });
}
