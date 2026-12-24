import type { Page } from "@playwright/test";
import { expect, openPitch, seen, test, type Lang } from "./pitches-helpers";

/** The one image viewer of the site, from the picture of a pitch. */
const texts = {
  ar: { open: "عرض صورة ملاعب النخيل كاملة", zoomIn: "تكبير", zoomOut: "تصغير", whole: "عرض الصورة كاملة", close: "إغلاق", retry: "إعادة المحاولة" },
  en: { open: "View the whole picture of Nakheel Pitches", zoomIn: "Zoom in", zoomOut: "Zoom out", whole: "Show the whole picture", close: "Close", retry: "Try again" },
} as const;

const viewer = (page: Page) => page.locator("[data-viewer]");
const picture = (page: Page) => viewer(page).locator("[data-picture]");
const scale = async (page: Page) => Number(await picture(page).getAttribute("data-scale"));
const thumbnail = (page: Page) => seen(page, "[data-open-viewer]");

async function open(page: Page, lang: Lang) {
  await page.getByRole("button", { name: texts[lang].open }).click();
  await expect(page.getByRole("dialog", { name: lang === "ar" ? "ملاعب النخيل" : "Nakheel Pitches" })).toBeVisible();
  await expect(viewer(page).locator("[data-state=ready]")).toBeVisible();
}

/** Where the picture has come to rest. */
async function settled(page: Page) {
  await expect
    .poll(() => viewer(page).evaluate((node) => node.getAnimations({ subtree: true }).filter((one) => one.playState === "running").length))
    .toBe(0);
  return (await picture(page).boundingBox())!;
}

for (const lang of ["ar", "en"] as const) {
  test(`${lang}: the picture opens whole, and is enlarged and set back`, async ({ page }) => {
    const code: string[] = [];
    await openPitch(page, lang);
    page.on("request", (request) => {
      if (request.resourceType() === "script") code.push(request.url());
    });
    await open(page, lang);
    // The viewer's code is not part of the page: it came with the press.
    expect(code.length).toBeGreaterThan(0);

    // Whole: inside the window on every side, in the shape of the file itself.
    const box = await settled(page);
    const window = page.viewportSize()!;
    expect(box.x).toBeGreaterThanOrEqual(-0.5);
    expect(box.y).toBeGreaterThanOrEqual(-0.5);
    expect(box.x + box.width).toBeLessThanOrEqual(window.width + 0.5);
    expect(box.y + box.height).toBeLessThanOrEqual(window.height + 0.5);
    const shape = await picture(page)
      .locator("img")
      .last()
      .evaluate((img: HTMLImageElement) => img.naturalWidth / img.naturalHeight);
    expect(box.width / box.height).toBeCloseTo(shape, 1);

    const zoomIn = viewer(page).getByRole("button", { name: texts[lang].zoomIn });
    const zoomOut = viewer(page).getByRole("button", { name: texts[lang].zoomOut });
    await expect(zoomOut).toHaveAttribute("aria-disabled", "true");
    await zoomIn.click();
    await expect.poll(() => scale(page)).toBe(1.5);
    const whole = viewer(page).getByRole("button", { name: texts[lang].whole });
    await expect(whole).toHaveText("150%");
    for (let i = 0; i < 3; i++) await zoomIn.click();
    await expect.poll(() => scale(page)).toBe(4);
    await expect(zoomIn).toHaveAttribute("aria-disabled", "true");
    await zoomOut.click();
    await expect.poll(() => scale(page)).toBeLessThan(4);
    await whole.click();
    await expect.poll(() => scale(page)).toBe(1);

    await viewer(page).getByRole("button", { name: texts[lang].close }).click();
    await expect(viewer(page)).toHaveCount(0);
    await expect(thumbnail(page)).toBeFocused();
  });
}

test("a double tap enlarges what was tapped, a drag moves it, and another sets it back", async ({ page }) => {
  await openPitch(page, "ar");
  await open(page, "ar");
  const box = await settled(page);
  const at = { x: box.x + box.width * 0.25, y: box.y + box.height / 2 };
  await page.mouse.dblclick(at.x, at.y);
  await expect.poll(() => scale(page)).toBe(2.5);
  const large = await settled(page);
  // The point under the finger is still the same point of the picture.
  expect((at.x - large.x) / large.width).toBeCloseTo(0.25, 1);

  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x - 60, at.y, { steps: 4 });
  await page.mouse.up();
  expect((await settled(page)).x).toBeCloseTo(large.x - 60, 0);

  await page.waitForTimeout(350);
  await page.mouse.dblclick(at.x, at.y);
  await expect.poll(() => scale(page)).toBe(1);
});

test("two fingers enlarge it", async ({ page, isMobile }) => {
  test.skip(!isMobile, "needs a touch screen");
  await openPitch(page, "ar");
  await open(page, "ar");
  const box = await settled(page);
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const touch = await page.context().newCDPSession(page);
  const fingers = (gap: number) => [
    { x: middle.x - gap, y: middle.y, id: 1 },
    { x: middle.x + gap, y: middle.y, id: 2 },
  ];
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: fingers(40) });
  for (const gap of [60, 80, 100, 120]) {
    await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: fingers(gap) });
  }
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(() => scale(page)).toBeGreaterThan(2.5);
  // The page behind has not been enlarged with it.
  expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1);
});

test("the keyboard enlarges, moves and closes it, and the focus returns", async ({ page }) => {
  await openPitch(page, "en");
  const address = page.url();
  await thumbnail(page).focus();
  await page.keyboard.press("Enter");
  await expect(viewer(page).locator("[data-state=ready]")).toBeVisible();
  await page.keyboard.press("+");
  await page.keyboard.press("+");
  await expect.poll(() => scale(page)).toBe(2.25);
  const before = await settled(page);
  await page.keyboard.press("ArrowRight");
  await expect.poll(async () => (await settled(page)).x).toBeLessThan(before.x);
  await page.keyboard.press("0");
  await expect.poll(() => scale(page)).toBe(1);
  await page.keyboard.press("Escape");
  await expect(viewer(page)).toHaveCount(0);
  await expect(thumbnail(page)).toBeFocused();
  expect(page.url()).toBe(address);
});

test("back closes the picture and stays on the page; the next one leaves it", async ({ page }) => {
  await page.goto("/ar/pitches");
  await openPitch(page, "ar");
  const address = page.url();
  await open(page, "ar");
  await page.goBack();
  await expect(viewer(page)).toHaveCount(0);
  expect(page.url()).toBe(address);
  await expect(seen(page, "[data-slot]").first()).toBeVisible();

  // Closing by hand leaves no step behind, so one "back" is enough to leave.
  await open(page, "ar");
  await page.keyboard.press("Escape");
  await expect(viewer(page)).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/ar\/pitches$/);
});

test("a picture that does not load says so and is asked for again", async ({ page }) => {
  await openPitch(page, "ar");
  await expect(seen(page, "main img").first()).toHaveJSProperty("complete", true);
  await page.route("**/_next/image*", (route) => route.abort());
  await page.getByRole("button", { name: texts.ar.open }).click();
  const problem = viewer(page).getByRole("alert");
  await expect(problem).toContainText("تعذّر تحميل الصورة");
  await expect(viewer(page).getByRole("button", { name: texts.ar.close })).toBeVisible();

  await page.unroute("**/_next/image*");
  await problem.getByRole("button", { name: texts.ar.retry }).click();
  await expect(viewer(page).locator("[data-state=ready]")).toBeVisible();
  await expect(problem).toHaveCount(0);
});

test("without motion it opens and closes at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openPitch(page, "en");
  await open(page, "en");
  await page.keyboard.press("Escape");
  await expect(viewer(page)).toHaveCount(0);
  await expect(thumbnail(page)).toBeFocused();
});
