import { expect, type Locator, type Page } from "@playwright/test";

export async function ensureCreateDialog(page: Page): Promise<void> {
  const dialog = page.locator("dialog.create-task-dialog");
  if ((await dialog.count()) === 0 || !(await dialog.isVisible())) {
    await page.getByRole("button", { name: "+ Nova tarefa", exact: true }).click();
    await expect(dialog).toBeVisible();
  }
}

export async function clickCardMenuAction(
  card: Locator,
  label: string,
  tap = false,
): Promise<void> {
  const trigger = card.getByRole("button", { name: "Mais ações", exact: true });
  if (tap) {
    await trigger.tap();
  } else {
    await trigger.click();
  }
  const item = card.getByRole("menuitem", { name: label, exact: true });
  if (tap) {
    await item.tap();
  } else {
    await item.click();
  }
}

export async function openCardMenu(card: Locator, tap = false): Promise<void> {
  const trigger = card.getByRole("button", { name: "Mais ações", exact: true });
  if (tap) {
    await trigger.tap();
  } else {
    await trigger.click();
  }
  await expect(card.getByRole("menu")).toBeVisible();
}
