import { expect, test } from "@playwright/test";

test("abre o app local no Chromium sem erros", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  const response = await page.goto("/");
  expect(response?.ok()).toBe(true);

  await expect(page).toHaveTitle("Kanban Foco Diário");
  await expect(page.getByRole("heading", { level: 1, name: "Kanban Foco Diário" })).toBeVisible();
  expect(pageErrors).toEqual([]);
});
