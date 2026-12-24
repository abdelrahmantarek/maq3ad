import type { Page } from "@playwright/test";

/**
 * Has the server refuse the next confirmation. The button that does so is a tool for building the
 * site and is not part of the finished one, which these tests play against.
 */
export async function refuseNext(page: Page): Promise<void> {
  await page.route(
    /\/payments\/[^/]+\/demo$/,
    (route) => route.continue({ postData: JSON.stringify({ ...route.request().postDataJSON(), outcome: "decline" }) }),
    { times: 1 },
  );
}
