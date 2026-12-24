import { expect, type Locator } from "@playwright/test";

/*
 * The site's select is a button with a list of its own. A real <select>, never shown, stands
 * beside it and holds the name, the options and the value. Every function here takes the
 * field as found by its label or by `getByRole("combobox", { name })`.
 */

/** The button alone: once opened, the list carries the field's label too. */
const buttonOf = (field: Locator): Locator => field.and(field.page().locator("button"));

/** The hidden native element: `toHaveValue` works on it. */
export const nativeOf = (field: Locator): Locator => buttonOf(field).locator("xpath=following-sibling::select");

/** What a visitor can choose, without the "all of them" option and what is switched off. */
export const valuesOf = (field: Locator): Promise<string[]> =>
  nativeOf(field).evaluate((select: HTMLSelectElement) =>
    [...select.options].filter((option) => option.value && !option.disabled).map((option) => option.value),
  );

/** The list of a field that has just been opened, under it or in a sheet. */
export async function openList(field: Locator): Promise<Locator> {
  const button = buttonOf(field);
  await expect(button).toHaveAttribute("aria-expanded", "true");
  const list = button.page().locator(`[id="${await button.getAttribute("aria-controls")}"]`);
  await expect(list).toBeVisible();
  return list;
}

/** Chooses by pointer, by value or by place in the list, the first being 0. */
export async function choose(field: Locator, wanted: string | { index: number }): Promise<void> {
  const button = buttonOf(field);
  await button.click();
  const list = await openList(button);
  const row = list.locator(typeof wanted === "string" ? `[data-value="${wanted}"]` : `[data-index="${wanted.index}"]`);
  const value = (await row.getAttribute("data-value"))!;
  await row.click();
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(nativeOf(button)).toHaveValue(value);
}

/** Chooses without a pointer: the arrows walk down the list from its first row. */
export async function chooseWithKeys(field: Locator, value: string): Promise<void> {
  const button = buttonOf(field);
  const { keyboard } = button.page();
  await button.focus();
  await keyboard.press("ArrowDown");
  const list = await openList(button);
  const active = list.locator("[data-active]");
  await keyboard.press("PageUp");
  await expect(list.locator('[role="option"]:not([aria-disabled="true"])').first()).toHaveAttribute("data-active", "");
  for (let at = await active.getAttribute("data-value"); at !== value; at = await active.getAttribute("data-value")) {
    await keyboard.press("ArrowDown");
    // The arrows stop at the last row: a value that is not in the list ends here.
    await expect(active).not.toHaveAttribute("data-value", at!);
  }
  await keyboard.press("Enter");
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(button).toBeFocused();
  await expect(nativeOf(button)).toHaveValue(value);
}
